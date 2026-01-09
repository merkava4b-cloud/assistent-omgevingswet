import React, { useRef } from 'react';
import { UploadedDocument } from '../types';
import { processFile } from '../services/fileProcessing';

interface FileUploaderProps {
  onFilesAdded: (docs: UploadedDocument[]) => void;
  disabled: boolean;
}

const FileUploader: React.FC<FileUploaderProps> = ({ onFilesAdded, disabled }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files: File[] = Array.from(e.target.files);
      const docs: UploadedDocument[] = [];

      for (const file of files) {
        try {
          const doc = await processFile(file);
          docs.push(doc);
        } catch (err) {
          console.error("Error reading file", err);
        }
      }
      onFilesAdded(docs);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="mb-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        multiple
        accept=".txt,.md,.json,.csv,.pdf,.docx" // Accepting all, but processing as text
      />
      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled}
        className={`w-full py-3 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center text-slate-500 hover:bg-slate-50 hover:border-blue-400 transition-colors ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <span className="text-sm font-medium">Upload Documenten</span>
        <span className="text-[10px] text-slate-400">PDF, Word, Tekst (Google Docs als PDF)</span>
      </button>
    </div>
  );
};

export default FileUploader;