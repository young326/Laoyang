
import { Task, CalculatedTask, DiagramNode, DiagramLink } from '../types';

// Helper to get day difference
const getDayDiff = (d1: Date, d2: Date) => {
    const oneDay = 24 * 60 * 60 * 1000;
    return Math.round((d1.getTime() - d2.getTime()) / oneDay);
};

// Helper to add days
const addDays = (date: Date, days: number) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
};

/**
 * Performs the Critical Path Method (CPM) Forward and Backward pass calculations.
 */
export const calculateCPM = (tasks: Task[], projectStartDateStr: string = new Date().toISOString().split('T')[0]): CalculatedTask[] => {
  if (tasks.length === 0) return [];

  const projectStart = new Date(projectStartDateStr);
  const taskMap = new Map<string, CalculatedTask>();
  
  // Initialize map with base data
  tasks.forEach(t => {
    let duration = t.duration;
    
    // Force duration to 0 if milestone
    if (t.isMilestone) {
        duration = 0;
    } else if (t.manualStartDate && t.manualEndDate) {
        // Recalculate duration if both Manual Start and End are present
        const start = new Date(t.manualStartDate);
        const end = new Date(t.manualEndDate);
        const diff = getDayDiff(end, start);
        duration = Math.max(0, diff); 
    }

    taskMap.set(t.id, {
      ...t,
      duration: duration,
      es: 0,
      ef: 0,
      ls: Infinity,
      lf: Infinity,
      slack: 0,
      isCritical: false,
      row: 0,
      startDateObj: projectStart,
      endDateObj: projectStart
    });
  });

  // 1. Forward Pass (ES, EF)
  let changed = true;
  let iterations = 0;
  const maxIterations = tasks.length + 2;

  while (changed && iterations < maxIterations) {
    changed = false;
    iterations++;
    
    taskMap.forEach((node) => {
      let maxPrevEF = 0;
      node.predecessors.forEach(predId => {
        const pred = taskMap.get(predId);
        if (pred) {
          maxPrevEF = Math.max(maxPrevEF, pred.ef);
        }
      });

      let newES = maxPrevEF;
      
      // Apply Manual Start Date Constraint (Start No Earlier Than)
      if (node.manualStartDate) {
          const manualStart = new Date(node.manualStartDate);
          const offset = getDayDiff(manualStart, projectStart);
          newES = Math.max(newES, offset);
      }

      const newEF = newES + node.duration;

      if (node.es !== newES || node.ef !== newEF) {
        node.es = newES;
        node.ef = newEF;
        changed = true;
      }
    });
  }

  // 2. Determine Project Duration
  let projectDuration = 0;
  taskMap.forEach(node => {
    projectDuration = Math.max(projectDuration, node.ef);
  });

  // 3. Backward Pass (LS, LF)
  const successors = new Map<string, string[]>();
  tasks.forEach(t => {
    t.predecessors.forEach(p => {
      if (!successors.has(p)) successors.set(p, []);
      successors.get(p)?.push(t.id);
    });
  });

  // Initialize terminal nodes
  taskMap.forEach(node => {
    const nodeSuccessors = successors.get(node.id) || [];
    if (nodeSuccessors.length === 0) {
      node.lf = projectDuration;
      node.ls = node.lf - node.duration;
    }
  });

  // Iterative Backward Pass
  changed = true;
  iterations = 0;
  while (changed && iterations < maxIterations) {
    changed = false;
    iterations++;

    taskMap.forEach(node => {
      const nodeSuccessors = successors.get(node.id) || [];
      if (nodeSuccessors.length > 0) {
        let minSuccLS = Infinity;
        nodeSuccessors.forEach(succId => {
          const succ = taskMap.get(succId);
          if (succ) {
            minSuccLS = Math.min(minSuccLS, succ.ls);
          }
        });
        
        if (minSuccLS !== Infinity) {
           const newLF = minSuccLS;
           const newLS = newLF - node.duration;
           
           if (node.lf !== newLF || node.ls !== newLS) {
             node.lf = newLF;
             node.ls = newLS;
             changed = true;
           }
        }
      }
    });
  }

  // 4. Calculate Slack, Criticality & Final Date Objects
  const sortedTasks: CalculatedTask[] = [];
  taskMap.forEach(node => {
    node.slack = node.ls - node.es;
    node.isCritical = node.slack < 0.01;
    
    // Hydrate Date Objects for Display
    node.startDateObj = addDays(projectStart, node.es);
    node.endDateObj = addDays(projectStart, node.ef);

    sortedTasks.push(node);
  });

  // Sort for layout
  sortedTasks.sort((a, b) => {
    if (Math.abs(a.es - b.es) > 0.01) return a.es - b.es;
    if (a.isCritical && !b.isCritical) return -1;
    if (!a.isCritical && b.isCritical) return 1;
    return parseInt(a.id) - parseInt(b.id);
  });

  // 5. Advanced Row Packing
  const rows: number[] = []; 

  sortedTasks.forEach(task => {
    let assignedRow = -1;
    
    const drivingPreds = task.predecessors
        .map(id => taskMap.get(id))
        .filter(p => p && Math.abs(p.ef - task.es) < 0.01) as CalculatedTask[];

    drivingPreds.sort((a, b) => {
        if (a.isCritical && !b.isCritical) return -1;
        if (!a.isCritical && b.isCritical) return 1;
        return (a.row ?? 999) - (b.row ?? 999);
    });

    for (const pred of drivingPreds) {
        if (pred.row !== undefined) {
            const rowFreeTime = rows[pred.row] || 0;
            if (rowFreeTime <= task.es + 0.0001) {
                assignedRow = pred.row;
                break;
            }
        }
    }

    if (assignedRow === -1) {
        for (let i = 0; i < rows.length; i++) {
            if ((rows[i] || 0) <= task.es + 0.0001) {
                assignedRow = i;
                break;
            }
        }
    }

    if (assignedRow === -1) {
      assignedRow = rows.length;
      rows.push(0);
    }

    rows[assignedRow] = task.ef;
    task.row = assignedRow;
  });

  return sortedTasks;
};

/**
 * Assigns X,Y coordinates based on Time-Scale (Time Location)
 */
export const layoutGraph = (tasks: CalculatedTask[], dayWidth: number = 60, rowHeight: number = 80): { nodes: DiagramNode[], links: DiagramLink[], width: number, height: number, maxDays: number } => {
  
  // Increased header height for 3-row calendar (Year/Month + Week + Day)
  const HEADER_HEIGHT = 80;
  const PADDING_LEFT = 40;
  const PADDING_TOP = 30;

  const nodes: DiagramNode[] = tasks.map(t => ({
    ...t,
    x: PADDING_LEFT + t.es * dayWidth,
    y: PADDING_TOP + t.row * rowHeight + HEADER_HEIGHT,
    width: t.duration * dayWidth,
    height: rowHeight
  }));

  const maxDays = Math.max(...tasks.map(t => t.ef), 10);
  const width = PADDING_LEFT + maxDays * dayWidth + 100;
  const height = PADDING_TOP + (Math.max(...tasks.map(t => t.row), 0) + 1) * rowHeight + HEADER_HEIGHT + 50;

  const nodeMap = new Map<string, DiagramNode>();
  nodes.forEach(n => nodeMap.set(n.id, n));

  const links: DiagramLink[] = [];
  
  nodes.forEach(node => {
    node.predecessors.forEach(predId => {
      const source = nodeMap.get(predId);
      if (source) {
        links.push({
          source,
          target: node,
          isCritical: source.isCritical && node.isCritical && (Math.abs(source.ef - node.es) < 0.01),
          type: 'FS'
        });
      }
    });
  });

  return { nodes, links, width, height, maxDays };
};
