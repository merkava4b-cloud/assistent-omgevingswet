import React, { useEffect, useRef } from 'react';
import { Message } from '../types';

interface TranscriptProps {
  messages: Message[];
}

const Transcript: React.FC<TranscriptProps> = ({ messages }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white/50 rounded-xl border border-slate-200 shadow-inner max-h-[400px]" ref={scrollRef}>
      {messages.length === 0 && (
        <div className="text-center text-slate-500 italic mt-10">
          Start het gesprek om uw vraag over de Omgevingswet te stellen...
        </div>
      )}
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
        >
          <div
            className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
              msg.role === 'user'
                ? 'bg-blue-600 text-white rounded-br-none'
                : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none'
            }`}
          >
             <p className="font-semibold text-xs mb-1 opacity-70">
                {msg.role === 'user' ? 'U' : 'Assistent Omgevingswet'}
             </p>
             <p className="leading-relaxed">{msg.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default Transcript;