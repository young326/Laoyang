
export type Language = 'zh' | 'en';

export interface Task {
  id: string;
  name: string;
  duration: number;
  predecessors: string[]; // Array of Task IDs
  
  // New Attributes
  resource?: string; // e.g., "Team A", "Excavator"
  quantity?: number; // e.g., 100
  unit?: string;     // e.g., "m3", "m2"
  
  // Date Constraints
  manualStartDate?: string; // YYYY-MM-DD
  manualEndDate?: string;   // YYYY-MM-DD

  // Milestone Flag
  isMilestone?: boolean;
}

export interface CalculatedTask extends Task {
  es: number; // Early Start
  ef: number; // Early Finish
  ls: number; // Late Start
  lf: number; // Late Finish
  slack: number; // Total Float
  isCritical: boolean;
  row: number; // Vertical lane index for time-scaled layout
  
  // Calculated Date Objects (for display)
  startDateObj: Date;
  endDateObj: Date;
}

export interface DiagramNode extends CalculatedTask {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagramLink {
  source: DiagramNode;
  target: DiagramNode;
  isCritical: boolean;
  type: 'FS'; // Finish-to-Start (currently supporting FS)
}

export enum ViewMode {
  TABLE = 'TABLE',
  DIAGRAM = 'DIAGRAM',
  SPLIT = 'SPLIT'
}

export interface GeminiTaskResponse {
  id: string;
  name: string;
  duration: number;
  predecessors: string[];
  resource?: string;
  quantity?: number;
  unit?: string;
}
