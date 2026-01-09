import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { MODEL_NAME, BASE_SYSTEM_INSTRUCTION } from '../constants';
import { createPcmBlob, base64ToUint8Array, decodeAudioData } from './audioUtils';

export class GeminiLiveService {
  private ai: GoogleGenAI;
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private outputNode: GainNode | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextStartTime: number = 0;
  private sessionPromise: Promise<any> | null = null;
  private onCloseCallback: () => void = () => {};
  private onMessageCallback: (msg: LiveServerMessage) => void = () => {};
  private onErrorCallback: (err: any) => void = () => {};

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  public async connect(
    documentContext: string,
    enableSearch: boolean,
    onMessage: (msg: LiveServerMessage) => void,
    onClose: () => void,
    onError: (err: any) => void
  ) {
    this.onMessageCallback = onMessage;
    this.onCloseCallback = onClose;
    this.onErrorCallback = onError;

    // Initialize Audio Contexts with 'interactive' latency hint for faster response
    this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ 
      sampleRate: 16000, 
      latencyHint: 'interactive' 
    });
    this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ 
      latencyHint: 'interactive' 
    });
    
    if (this.inputAudioContext.state === 'suspended') await this.inputAudioContext.resume();
    if (this.outputAudioContext.state === 'suspended') await this.outputAudioContext.resume();

    this.outputNode = this.outputAudioContext!.createGain();
    this.outputNode.connect(this.outputAudioContext!.destination);

    // Get Microphone Stream
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Determine System Instruction based on Search Mode
    // OPTIMIZATION: We do NOT put the documents in here anymore to speed up the handshake.
    // Documents are sent as a message immediately after connection.
    let systemInstruction = "";
    
    if (enableSearch) {
      systemInstruction = `
Je bent "Assistent Omgevingswet".

Instructies:
1. Brongebruik: Gebruik EERST de aangeleverde context (die volgt direct hierna).
2. Internet: Als het antwoord NIET in de context staat, mag je Google Search gebruiken.
3. Voice-stijl: Houd het kort, professioneel en menselijk. Max 2-3 zinnen.
      `;
    } else {
      systemInstruction = BASE_SYSTEM_INSTRUCTION;
    }

    // Configure Tools
    const tools = enableSearch ? [{ googleSearch: {} }] : [];

    this.sessionPromise = this.ai.live.connect({
      model: MODEL_NAME,
      callbacks: {
        onopen: async () => {
             this.handleOpen(stream);
             // INJECT DOCUMENTS HERE for faster processing
             if (documentContext && documentContext.trim().length > 0) {
                 const session = await this.sessionPromise;
                 // We send this as a text part. The 'SYSTEM_INJECT:' prefix allows the UI to hide it.
                 // We ask for a short confirmation to ensure the model has processed it.
                 session.send({
                     parts: [{ 
                         text: `SYSTEM_INJECT: Hier zijn de documenten voor deze sessie. Lees ze in, maar vat ze NIET samen. Zeg alleen kort "Ik heb de documenten ontvangen" en wacht op mijn vraag.\n\n${documentContext}` 
                     }],
                     endOfTurn: true
                 });
             }
        },
        onmessage: this.handleMessage.bind(this),
        onclose: this.handleClose.bind(this),
        onerror: this.handleError.bind(this),
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Fenrir' } },
        },
        systemInstruction: systemInstruction,
        tools: tools,
        inputAudioTranscription: {}, 
        outputAudioTranscription: {}, 
      },
    });

    return this.sessionPromise;
  }

  private handleOpen(stream: MediaStream) {
    if (!this.inputAudioContext) return;

    this.inputSource = this.inputAudioContext.createMediaStreamSource(stream);
    // Reduced buffer size from 4096 to 2048 to decrease input latency by ~128ms
    this.scriptProcessor = this.inputAudioContext.createScriptProcessor(2048, 1, 1);

    this.scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
      const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
      const pcmBlob = createPcmBlob(inputData);
      
      this.sessionPromise?.then((session) => {
        session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    this.inputSource.connect(this.scriptProcessor);
    this.scriptProcessor.connect(this.inputAudioContext.destination);
  }

  private async handleMessage(message: LiveServerMessage) {
    this.onMessageCallback(message); 

    const serverContent = message.serverContent;

    if (serverContent?.interrupted) {
      this.stopAllAudio();
      this.nextStartTime = 0;
      return;
    }

    const base64Audio = serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio && this.outputAudioContext && this.outputNode) {
      try {
        // Ensure context is running (sometimes it suspends on inactivity)
        if (this.outputAudioContext.state === 'suspended') {
            await this.outputAudioContext.resume();
        }

        const rawData = base64ToUint8Array(base64Audio);
        // Gemini sends 24kHz audio. We tell decodeAudioData to create a 24kHz buffer.
        // The outputAudioContext (running at system rate, e.g. 48k) will handle resampling.
        const audioBuffer = await decodeAudioData(rawData, this.outputAudioContext, 24000);

        this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
        
        const source = this.outputAudioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.outputNode);
        
        source.addEventListener('ended', () => {
          this.activeSources.delete(source);
        });

        source.start(this.nextStartTime);
        this.activeSources.add(source);

        this.nextStartTime += audioBuffer.duration;
      } catch (e) {
        console.error("Error processing audio chunk", e);
      }
    }
  }

  private stopAllAudio() {
    this.activeSources.forEach((source) => {
      try {
        source.stop();
      } catch (e) {
      }
    });
    this.activeSources.clear();
  }

  private handleClose() {
    this.cleanup();
    this.onCloseCallback();
  }

  private handleError(e: any) {
    console.error("Gemini Live Error", e);
    this.cleanup();
    this.onErrorCallback(e);
  }

  public async disconnect() {
    if (this.sessionPromise) {
      const session = await this.sessionPromise;
      session.close(); 
    }
    
    this.cleanup();
  }

  private cleanup() {
    this.stopAllAudio();
    
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    if (this.inputSource) {
      this.inputSource.disconnect();
      this.inputSource = null;
    }
    if (this.inputAudioContext) {
      this.inputAudioContext.close();
      this.inputAudioContext = null;
    }
    if (this.outputAudioContext) {
      this.outputAudioContext.close();
      this.outputAudioContext = null;
    }
  }
}