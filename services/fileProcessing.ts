import { UploadedDocument } from '../types';

export async function processFile(file: File): Promise<UploadedDocument> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const content = event.target?.result as string;
      
      resolve({
        id: Math.random().toString(36).substring(7),
        name: file.name,
        type: file.type,
        content: content,
        size: file.size
      });
    };

    reader.onerror = (error) => reject(error);

    // In a full production app, you would use libraries like pdfjs-dist or mammoth.js here
    // to parse binary PDF/Word files. For this environment, we rely on text reading.
    // We try to read everything as text. If it's binary, it might look garbage-like, 
    // effectively simulating the need for a parser or text-based formats.
    reader.readAsText(file);
  });
}