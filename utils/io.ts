
import { Task, Language } from '../types';
import { translations } from './i18n';

/**
 * Parses Microsoft Project XML format (simplified) into Task objects.
 */
export const parseProjectXML = (xmlContent: string): Task[] => {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlContent, "text/xml");
  const tasks: Task[] = [];
  const xmlTasks = xmlDoc.getElementsByTagName("Task");
  
  const uidMap = new Map<string, string>();

  // First pass: Identify Tasks
  Array.from(xmlTasks).forEach((xmlTask) => {
    const uid = xmlTask.getElementsByTagName("UID")[0]?.textContent;
    const name = xmlTask.getElementsByTagName("Name")[0]?.textContent || "Unnamed Task";
    const summary = xmlTask.getElementsByTagName("Summary")[0]?.textContent;
    
    // Skip summary tasks (folders) for simple CPM, usually Summary='1'
    if (summary === '1') return;
    
    if (!uid) return;

    // Duration Parsing (Standard MSP XML format is PT8H0M0S for 8 hours)
    const durationStr = xmlTask.getElementsByTagName("Duration")[0]?.textContent || "";
    let duration = 1;
    
    if (durationStr.startsWith("PT")) {
        // Example: PT40H0M0S -> 40 Hours
        const hMatch = durationStr.match(/(\d+)H/);
        const hours = hMatch ? parseInt(hMatch[1]) : 0;
        // Convert hours to days (assuming 8h day)
        duration = Math.max(1, Math.ceil(hours / 8));
    } else {
        // Legacy format fallback
        duration = 1;
    }

    tasks.push({
      id: uid,
      name: name,
      duration: duration,
      predecessors: []
    });
    uidMap.set(uid, uid);
  });

  // Second pass: Predecessors
  Array.from(xmlTasks).forEach((xmlTask) => {
    const uid = xmlTask.getElementsByTagName("UID")[0]?.textContent;
    if (!uid) return;
    
    const task = tasks.find(t => t.id === uid);
    if (!task) return;

    const preds = xmlTask.getElementsByTagName("PredecessorLink");
    Array.from(preds).forEach(pred => {
        const predUid = pred.getElementsByTagName("PredecessorUID")[0]?.textContent;
        // Only add if the predecessor exists in our filtered list (not a summary task)
        if (predUid && uidMap.has(predUid)) {
            task.predecessors.push(predUid);
        }
    });
  });

  return tasks.length > 0 ? tasks : [];
};

/**
 * Exports tasks to a Microsoft Project compatible XML string.
 */
export const exportToXML = (tasks: Task[]): string => {
    const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
<Title>ZebraPlan Export</Title>
<Tasks>`;
    
    const body = tasks.map(t => {
        const preds = t.predecessors.map(p => `
    <PredecessorLink>
        <PredecessorUID>${p}</PredecessorUID>
        <Type>1</Type>
    </PredecessorLink>`).join('');
        
        return `
  <Task>
    <UID>${t.id}</UID>
    <ID>${t.id}</ID>
    <Name>${escapeXml(t.name)}</Name>
    <Duration>PT${t.duration * 8}H0M0S</Duration>
    <Active>1</Active>
    <Manual>0</Manual>
    ${preds}
  </Task>`;
    }).join('');

    const footer = `
</Tasks>
</Project>`;
    return header + body + footer;
};

function escapeXml(unsafe: string) {
    return unsafe.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
        }
        return c;
    });
}

export const downloadFile = (content: string, filename: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const generatePkgContent = (lang: Language): string => {
    const t = translations[lang];
    return `PKG_HEADER_SIMULATION_V1
================================================
${t.pkgHeader}
================================================

${t.pkgDesc}

[Mock Binary Data Follows]
0xDEADBEEF 0xCAFEBABE 0x00000000 ...
`;
};
