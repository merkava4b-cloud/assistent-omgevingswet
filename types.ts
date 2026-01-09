export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export interface AudioVolume {
  input: number;
  output: number;
}

export interface UploadedDocument {
  id: string;
  name: string;
  type: string;
  content: string; // Text content extracted from the file
  size: number;
}