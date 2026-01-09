import React, { useState, useCallback, useRef } from 'react';
import { GeminiLiveService } from './services/geminiLiveService';
import VoiceVisualizer from './components/VoiceVisualizer';
import Transcript from './components/Transcript';
import FileUploader from './components/FileUploader';
import { ConnectionState, Message, UploadedDocument } from './types';
import { LiveServerMessage } from '@google/genai';

const App: React.FC = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [messages, setMessages] = useState<Message[]>([]);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [useSearch, setUseSearch] = useState<boolean>(false); // State for Google Search
  const liveServiceRef = useRef<GeminiLiveService | null>(null);

  const handleMessage = useCallback((msg: LiveServerMessage) => {
    const serverContent = msg.serverContent;

    if (serverContent?.inputTranscription) {
        const text = serverContent.inputTranscription.text;
        // Filter out the large context injection message so it doesn't clutter the UI
        if (text && !text.startsWith('SYSTEM_INJECT:')) {
             setMessages(prev => {
                const last = prev[prev.length - 1];
                if (last && last.role === 'user') {
                     return [...prev.slice(0, -1), { ...last, text: last.text + text }];
                }
                return [...prev, { id: Date.now().toString(), role: 'user', text, timestamp: new Date() }];
             });
        }
    }

    if (serverContent?.outputTranscription) {
        const text = serverContent.outputTranscription.text;
        if (text) {
            setMessages(prev => {
                const last = prev[prev.length - 1];
                if (last && last.role === 'model') {
                     return [...prev.slice(0, -1), { ...last, text: last.text + text }];
                }
                return [...prev, { id: Date.now().toString(), role: 'model', text, timestamp: new Date() }];
            });
        }
    }
  }, []);

  const handleFilesAdded = (newDocs: UploadedDocument[]) => {
    setDocuments(prev => [...prev, ...newDocs]);
  };

  const removeDocument = (id: string) => {
      setDocuments(prev => prev.filter(d => d.id !== id));
  };

  const toggleConnection = async () => {
    if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) {
      if (liveServiceRef.current) {
        await liveServiceRef.current.disconnect();
      }
      setConnectionState(ConnectionState.DISCONNECTED);
      liveServiceRef.current = null;
    } else {
      setConnectionState(ConnectionState.CONNECTING);
      try {
        const apiKey = process.env.API_KEY;
        if (!apiKey) {
            alert("API Key missing");
            setConnectionState(ConnectionState.DISCONNECTED);
            return;
        }

        // Prepare context from documents
        let docContext = "";
        if (documents.length > 0) {
            docContext = documents.map(d => `--- BEGIN DOCUMENT: ${d.name} ---\n${d.content}\n--- EINDE DOCUMENT ---`).join("\n\n");
        } 

        const service = new GeminiLiveService(apiKey);
        liveServiceRef.current = service;

        await service.connect(
          docContext,
          useSearch, // Pass the search toggle state
          handleMessage,
          () => setConnectionState(ConnectionState.DISCONNECTED),
          (err) => {
            console.error("Connection error in App:", err);
            setConnectionState(ConnectionState.ERROR);
          }
        );
        setConnectionState(ConnectionState.CONNECTED);
        
        let welcomeText = "";
        if (documents.length > 0 && useSearch) {
            welcomeText = `Ik gebruik uw ${documents.length} documenten én Google Search. Wat wilt u weten?`;
        } else if (documents.length > 0) {
            welcomeText = `Ik gebruik uitsluitend uw ${documents.length} documenten. Wat wilt u weten?`;
        } else if (useSearch) {
            welcomeText = "Ik heb geen documenten, maar ik kan wel op internet zoeken. Waarmee kan ik helpen?";
        } else {
            welcomeText = "Ik heb nog geen documenten ontvangen. Upload bestanden of zet 'Internet Zoeken' aan.";
        }

        setMessages([{
            id: 'init',
            role: 'model',
            text: welcomeText,
            timestamp: new Date()
        }]);

      } catch (error) {
        console.error("Connection failed", error);
        setConnectionState(ConnectionState.ERROR);
      }
    }
  };

  return (
    <div className="flex flex-col h-full max-w-lg mx-auto bg-slate-50 border-x border-slate-200 shadow-2xl overflow-hidden font-sans">
      {/* Header */}
      <header className="bg-white p-4 border-b border-slate-200 flex items-center justify-between shrink-0 z-10">
        <div>
          <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2 h-8 bg-blue-600 rounded-full"></span>
            Assistent Omgevingswet
          </h1>
          <p className="text-xs text-slate-500 mt-1 ml-4">
            Document-expert (RAG)
          </p>
        </div>
        <div className={`px-2 py-1 rounded text-xs font-semibold ${
            connectionState === ConnectionState.CONNECTED ? 'bg-green-100 text-green-700' :
            connectionState === ConnectionState.CONNECTING ? 'bg-yellow-100 text-yellow-700' :
            connectionState === ConnectionState.ERROR ? 'bg-red-100 text-red-700' :
            'bg-slate-100 text-slate-500'
        }`}>
            {connectionState === ConnectionState.CONNECTED ? 'LIVE' : 
             connectionState === ConnectionState.CONNECTING ? 'VERBINDEN...' : 
             connectionState === ConnectionState.ERROR ? 'FOUT' : 'OFFLINE'}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col p-4 relative overflow-hidden bg-slate-50">
        
        {/* Controls Area (Upload + Search Toggle) */}
        <div className={`transition-all duration-300 ${connectionState === ConnectionState.CONNECTED ? 'h-0 overflow-hidden opacity-0' : 'block opacity-100'}`}>
             
             {/* Search Toggle */}
             <div className="mb-4 flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${useSearch ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-400'}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-slate-700">Internet Zoeken</p>
                        <p className="text-[10px] text-slate-500">Google Search gebruiken indien nodig</p>
                    </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={useSearch} onChange={(e) => setUseSearch(e.target.checked)} className="sr-only peer" />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
             </div>

             <FileUploader onFilesAdded={handleFilesAdded} disabled={connectionState !== ConnectionState.DISCONNECTED} />
             
             {documents.length > 0 && (
                 <div className="flex flex-wrap gap-2 mb-4 max-h-[100px] overflow-y-auto">
                     {documents.map(doc => (
                         <div key={doc.id} className="bg-white border border-slate-300 rounded-md px-3 py-1 text-xs flex items-center gap-2 shadow-sm">
                             <span className="truncate max-w-[150px] font-medium text-slate-700">{doc.name}</span>
                             <button onClick={() => removeDocument(doc.id)} className="text-red-400 hover:text-red-600 font-bold">×</button>
                         </div>
                     ))}
                 </div>
             )}
        </div>

        {/* Visualizer */}
        <div className={`flex-1 flex flex-col items-center justify-center min-h-[150px] transition-all duration-500 ${connectionState === ConnectionState.CONNECTED ? 'scale-100' : 'scale-95 opacity-80'}`}>
             <VoiceVisualizer isActive={connectionState === ConnectionState.CONNECTED} />
             <p className="mt-4 text-center text-slate-600 font-medium px-4">
                {connectionState === ConnectionState.CONNECTED 
                    ? useSearch 
                        ? `Luisterend... (Documenten + Internet)` 
                        : `Luisterend... (Alleen Documenten)`
                    : "Upload documenten, kies uw modus en start"}
             </p>
        </div>

        {/* Transcript */}
        <div className="mt-4 flex-1 max-h-[35%] flex flex-col min-h-0">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 pl-1">Gesprek</h3>
            <Transcript messages={messages} />
        </div>
      </main>

      {/* Footer */}
      <footer className="p-4 bg-white border-t border-slate-200 shrink-0">
        <button
            onClick={toggleConnection}
            disabled={connectionState === ConnectionState.CONNECTING}
            className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg transition-all transform active:scale-[0.98] flex items-center justify-center gap-3 ${
                connectionState === ConnectionState.CONNECTED 
                ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-200'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200'
            }`}
        >
            {connectionState === ConnectionState.CONNECTED ? (
                <>Beëindig Gesprek</>
            ) : (
                <>Start Analyse & Gesprek</>
            )}
        </button>
      </footer>
    </div>
  );
};

export default App;