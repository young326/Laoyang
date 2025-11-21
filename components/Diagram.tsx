
import React, { useMemo, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { CalculatedTask, DiagramNode, Language } from '../types';
import { layoutGraph } from '../utils/cpm';
import { translations } from '../utils/i18n';

export interface DiagramHandle {
  exportImage: () => void;
  exportSVG: () => void;
  print: () => void;
}

interface DiagramProps {
  tasks: CalculatedTask[];
  lang: Language;
  onTaskClick?: (task: DiagramNode) => void;
  projectStartDate: string;
}

// Constants for layout
const DAY_WIDTH = 70;
const ROW_HEIGHT = 100; 
const NODE_RADIUS = 6;
const HEADER_HEIGHT = 80;

const Diagram = forwardRef<DiagramHandle, DiagramProps>(({ tasks, lang, onTaskClick, projectStartDate }, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  // Tooltip State
  const [hoveredTask, setHoveredTask] = useState<{ task: DiagramNode, x: number, y: number } | null>(null);

  const t = translations[lang];

  const { nodes, links, width, height, maxDays } = useMemo(() => layoutGraph(tasks, DAY_WIDTH, ROW_HEIGHT), [tasks]);

  // --- Ruler Generation Logic ---
  const { daysHeader, weeksHeader, monthsHeader } = useMemo(() => {
    const startDate = new Date(projectStartDate);
    const days = [];
    const weeks = [];
    const months = [];

    let currentMonth = -1;
    
    // We iterate a bit past maxDays to fill the screen width if needed
    const totalDays = maxDays + 20; 

    for (let i = 0; i <= totalDays; i++) {
        const d = new Date(startDate);
        d.setDate(d.getDate() + i);
        const dayOfMonth = d.getDate();
        const dayOfWeek = d.getDay(); // 0 (Sun) - 6 (Sat)
        const monthIndex = d.getMonth();
        const year = d.getFullYear();

        // Day Item
        days.push({
            index: i,
            label: dayOfMonth,
            isWeekend: dayOfWeek === 0 || dayOfWeek === 6
        });

        // Week Logic (Start new week on Monday or if it's the first day)
        if (dayOfWeek === 1 || i === 0) {
             // Close previous week if not first iteration
             if (i > 0) {
                 const prevWeekIdx = weeks.length - 1;
                 if (prevWeekIdx >= 0) {
                     weeks[prevWeekIdx].span = i - weeks[prevWeekIdx].start;
                 }
             }
             // Get Week Number (Simple calc)
             const startOfYear = new Date(year, 0, 1);
             const pastDays = Math.floor((d.getTime() - startOfYear.getTime()) / 86400000);
             const weekNum = Math.ceil((pastDays + startOfYear.getDay() + 1) / 7);
             
             weeks.push({
                 start: i,
                 span: 1, // placeholder, updated next iteration
                 label: lang === 'zh' ? `${weekNum}周` : `W${weekNum}`
             });
        }

        // Month Logic
        if (monthIndex !== currentMonth) {
            if (currentMonth !== -1) {
                 const prevMonthIdx = months.length - 1;
                 months[prevMonthIdx].span = i - months[prevMonthIdx].start;
            }
            
            const monthLabel = d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' });
            months.push({
                start: i,
                span: 1, // placeholder
                label: monthLabel
            });
            currentMonth = monthIndex;
        }
    }

    // Close last week/month spans
    if (weeks.length > 0) weeks[weeks.length - 1].span = totalDays + 1 - weeks[weeks.length - 1].start;
    if (months.length > 0) months[months.length - 1].span = totalDays + 1 - months[months.length - 1].start;

    return { daysHeader: days, weeksHeader: weeks, monthsHeader: months };
  }, [projectStartDate, maxDays, lang]);

  useImperativeHandle(ref, () => ({
    exportSVG: () => {
        if (!svgRef.current) return;
        const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("width", width.toString());
        clone.setAttribute("height", height.toString());
        clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
        const g = clone.querySelector('g');
        if (g) {
            g.setAttribute("transform", "translate(0, 0) scale(1)");
        }
        const serializer = new XMLSerializer();
        const source = serializer.serializeToString(clone);
        const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = "diagram.svg";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },
    exportImage: () => {
        if (!svgRef.current) return;
        const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("width", width.toString());
        clone.setAttribute("height", height.toString());
        clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
        const g = clone.querySelector('g');
        if (g) {
            g.setAttribute("transform", "translate(0, 0) scale(1)");
        }
        const serializer = new XMLSerializer();
        const source = serializer.serializeToString(clone);
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0);
            const pngUrl = canvas.toDataURL("image/png");
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = "diagram.png";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
        };
    },
    print: () => {
        window.print();
    }
  }));

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const zoomSensitivity = 0.002; 
        const delta = -e.deltaY * zoomSensitivity;
        const newScale = Math.min(Math.max(0.2, scale + delta), 3.0);

        const worldX = (mouseX - offset.x) / scale;
        const worldY = (mouseY - offset.y) / scale;

        const newOffsetX = mouseX - worldX * newScale;
        const newOffsetY = mouseY - worldY * newScale;

        setScale(newScale);
        setOffset({ x: newOffsetX, y: newOffsetY });
    } else {
        setOffset(prev => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 || e.button === 1) {
        setIsDragging(true);
        setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        setOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleZoomIn = () => {
    setScale(prev => Math.min(prev * 1.2, 3.0));
  };

  const handleZoomOut = () => {
    setScale(prev => Math.max(prev / 1.2, 0.2));
  };

  const handleFit = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const fitScaleX = (rect.width - 100) / width;
    const fitScaleY = (rect.height - 100) / height;
    const newScale = Math.min(fitScaleX, fitScaleY, 1);
    setScale(newScale);
    setOffset({ x: 50, y: 50 });
  };

  const handleNodeEnter = (node: DiagramNode) => {
      const centerX = node.x + (node.width / 2);
      const centerY = node.y;
      const screenX = offset.x + centerX * scale;
      const screenY = offset.y + centerY * scale;
      setHoveredTask({ task: node, x: screenX, y: screenY });
  };

  const handleNodeLeave = () => {
      setHoveredTask(null);
  };

  const uniqueNodesMap = new Map<string, {x: number, y: number, isCritical: boolean, time: number}>();
  nodes.forEach(node => {
      const startKey = `${Math.round(node.x)},${Math.round(node.y)}`;
      const existingStart = uniqueNodesMap.get(startKey);
      uniqueNodesMap.set(startKey, {
          x: node.x, 
          y: node.y, 
          isCritical: node.isCritical || (existingStart?.isCritical ?? false),
          time: node.es
      });

      const endX = node.x + node.width;
      const endKey = `${Math.round(endX)},${Math.round(node.y)}`;
      const existingEnd = uniqueNodesMap.get(endKey);
      uniqueNodesMap.set(endKey, {
          x: endX, 
          y: node.y, 
          isCritical: node.isCritical || (existingEnd?.isCritical ?? false),
          time: node.ef
      });
  });

  return (
    <div 
        ref={containerRef}
        className="w-full h-full bg-[#f0f0f0] relative overflow-hidden cursor-grab active:cursor-grabbing select-none print:static print:w-full print:h-full print:bg-white print:overflow-visible"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
    >
      {/* UI Controls */}
      <div className="absolute top-4 right-4 z-10 bg-white/80 border border-gray-300 text-gray-600 text-[10px] px-2 py-1 rounded shadow pointer-events-none backdrop-blur print:hidden">
         {t.zoomHint}
      </div>

      <div className="absolute bottom-4 right-4 z-10 flex flex-col bg-white border border-gray-300 rounded shadow-md overflow-hidden print:hidden">
        <button onClick={handleZoomIn} className="p-2 hover:bg-gray-100 border-b border-gray-200" title="Zoom In">
             <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
        </button>
        <button onClick={handleZoomOut} className="p-2 hover:bg-gray-100 border-b border-gray-200" title="Zoom Out">
             <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
        </button>
        <button onClick={handleFit} className="p-2 hover:bg-gray-100" title="Fit to Screen">
             <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" /></svg>
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoveredTask && (
        <div 
            className="absolute z-50 bg-gray-800 text-white text-[10px] rounded p-2 shadow-xl pointer-events-none print:hidden opacity-90 backdrop-blur-sm transition-opacity duration-200"
            style={{ 
                left: hoveredTask.x, 
                top: hoveredTask.y,
                transform: 'translate(-50%, -120%)',
                minWidth: '160px'
            }}
        >
            <div className="font-bold border-b border-gray-600 pb-1 mb-1 truncate text-xs text-yellow-400">
                {hoveredTask.task.name}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                <span className="text-gray-400">ID:</span> <span className="font-mono">{hoveredTask.task.id}</span>
                <span className="text-gray-400">{t.duration}:</span> <span>{hoveredTask.task.duration} {t.days}</span>
                
                <span className="text-gray-400">{t.es}:</span> <span className="font-mono">{hoveredTask.task.es}</span>
                <span className="text-gray-400">{t.lf}:</span> <span className="font-mono">{hoveredTask.task.lf}</span>
                
                <span className="text-gray-400">{t.slack}:</span> 
                <span className={`${hoveredTask.task.slack < 0.01 ? 'text-red-400 font-bold' : 'text-green-400'}`}>
                    {Math.round(hoveredTask.task.slack * 10) / 10}
                </span>
                
                {hoveredTask.task.resource && (
                    <span className="text-gray-400 col-span-2 border-t border-gray-600 mt-1 pt-1">{t.res}: {hoveredTask.task.resource}</span>
                )}
            </div>
             <div className="absolute left-1/2 transform -translate-x-1/2 -bottom-1 w-0 h-0 border-l-4 border-l-transparent border-r-4 border-r-transparent border-t-4 border-t-gray-800"></div>
        </div>
      )}

      <svg 
        ref={svgRef}
        width="100%" 
        height="100%"
      >
        <defs>
          {/* Markers */}
          <marker
            id="arrowhead-link"
            markerWidth="6"
            markerHeight="4"
            refX="5"
            refY="2"
            orient="auto"
          >
            <path d="M0,0 L0,4 L6,2 z" fill="#94a3b8" />
          </marker>
          
          <marker
            id="arrowhead-link-critical"
            markerWidth="6"
            markerHeight="4"
            refX="5"
            refY="2"
            orient="auto"
          >
            <path d="M0,0 L0,4 L6,2 z" fill="#dc2626" />
          </marker>

          <marker
            id="arrowhead-task-normal"
            markerWidth="6"
            markerHeight="4"
            refX="6"
            refY="2"
            orient="auto"
          >
             <path d="M0,0 L0,4 L6,2 z" fill="#2563eb" />
          </marker>

          <marker
            id="arrowhead-task-critical"
            markerWidth="6"
            markerHeight="4"
            refX="6"
            refY="2"
            orient="auto"
          >
             <path d="M0,0 L0,4 L6,2 z" fill="#dc2626" />
          </marker>
        </defs>

        <g transform={`translate(${offset.x}, ${offset.y}) scale(${scale})`}>
            
            {/* Background */}
            <rect x={0} y={HEADER_HEIGHT} width={width} height={height} fill="white" />

            {/* Grid Lines */}
            {daysHeader.map(day => (
                <line 
                    key={`grid-${day.index}`}
                    x1={40 + day.index * DAY_WIDTH} 
                    y1={HEADER_HEIGHT} 
                    x2={40 + day.index * DAY_WIDTH} 
                    y2={height} 
                    stroke={day.isWeekend ? "#e2e8f0" : "#f1f5f9"}
                    strokeWidth={day.isWeekend ? 1.5 : 1}
                />
            ))}

            {/* Calendar Ruler Header */}
            <g>
                {/* Backgrounds for Rows */}
                <rect x={0} y={0} width={width} height={30} fill="#e0e7ff" stroke="#cbd5e1" /> {/* Year/Month */}
                <rect x={0} y={30} width={width} height={25} fill="#f1f5f9" stroke="#cbd5e1" /> {/* Week */}
                <rect x={0} y={55} width={width} height={25} fill="#ffffff" stroke="#cbd5e1" /> {/* Day */}

                {/* Year/Month Level */}
                {monthsHeader.map((m, i) => (
                    <g key={`month-${i}`} transform={`translate(${40 + m.start * DAY_WIDTH}, 0)`}>
                         <rect x={0} y={0} width={m.span * DAY_WIDTH} height={30} fill="none" stroke="#94a3b8" strokeWidth={0.5} />
                         <text x={5} y={20} fontSize="12" fill="#1e3a8a" fontWeight="bold">{m.label}</text>
                    </g>
                ))}

                {/* Week Level */}
                {weeksHeader.map((w, i) => (
                    <g key={`week-${i}`} transform={`translate(${40 + w.start * DAY_WIDTH}, 30)`}>
                         <rect x={0} y={0} width={w.span * DAY_WIDTH} height={25} fill="none" stroke="#cbd5e1" strokeWidth={0.5} />
                         <text x={5} y={17} fontSize="10" fill="#475569">{w.label}</text>
                    </g>
                ))}

                {/* Day Level */}
                {daysHeader.map((d) => (
                    <g key={`day-${d.index}`} transform={`translate(${40 + d.index * DAY_WIDTH}, 55)`}>
                         <line x1={0} y1={0} x2={0} y2={25} stroke="#e2e8f0" strokeWidth={1} />
                         <text 
                            x={DAY_WIDTH / 2} 
                            y={17} 
                            fontSize="10" 
                            fill={d.isWeekend ? "#ef4444" : "#334155"} 
                            textAnchor="middle"
                            fontWeight={d.isWeekend ? "bold" : "normal"}
                         >
                            {d.label}
                         </text>
                    </g>
                ))}
            </g>

            {/* 1. Links (Dependencies) */}
            {links.map((link, i) => {
                const startX = link.source.x + link.source.width;
                const startY = link.source.y; 
                const endX = link.target.x;
                const endY = link.target.y; 
                
                // Skip if nodes are merged
                if (Math.abs(startX - endX) < 1 && Math.abs(startY - endY) < 1) {
                    return null;
                }

                let pathD = "";
                // Vertical drop
                if (Math.abs(startX - endX) < 1) {
                    pathD = `M ${startX} ${startY + (startY < endY ? NODE_RADIUS : -NODE_RADIUS)} L ${endX} ${endY + (startY < endY ? -NODE_RADIUS : NODE_RADIUS)}`;
                }
                // Different rows
                else if (link.target.row !== link.source.row) {
                     pathD = `M ${startX + NODE_RADIUS} ${startY} H ${endX - 10} V ${endY} H ${endX - NODE_RADIUS}`;
                     // If going backwards or straight down edge case
                     if (endX <= startX) {
                        pathD = `M ${startX + NODE_RADIUS} ${startY} H ${startX + 20} V ${endY} H ${endX - NODE_RADIUS}`;
                     }
                } else {
                     pathD = `M ${startX + NODE_RADIUS} ${startY} L ${endX - NODE_RADIUS} ${endY}`;
                }

                const isCriticalLink = link.isCritical;
                const strokeColor = isCriticalLink ? "#dc2626" : "#94a3b8";
                const strokeWidth = isCriticalLink ? 2 : 1;
                const marker = isCriticalLink ? "url(#arrowhead-link-critical)" : "url(#arrowhead-link)";

                return (
                    <path 
                        key={`link-${i}`}
                        d={pathD} 
                        fill="none" 
                        stroke={strokeColor} 
                        strokeWidth={strokeWidth}
                        strokeDasharray={isCriticalLink ? "none" : "4 2"}
                        markerEnd={marker}
                    />
                );
            })}

            {/* 2. Tasks (Arrows) */}
            {nodes.map((node) => {
                const startX = node.x;
                const endX = node.x + node.width;
                const centerY = node.y;
                const isCritical = node.isCritical;
                const strokeColor = isCritical ? "#dc2626" : "#2563eb";
                const strokeWidth = isCritical ? 3 : 1.5;
                const arrowMarker = isCritical ? "url(#arrowhead-task-critical)" : "url(#arrowhead-task-normal)";

                // Don't render arrow if task is too short (Start/Milestone) to prevent inverted arrows
                const renderArrow = node.width > (NODE_RADIUS * 2);

                return (
                    <g 
                        key={node.id} 
                        className="group cursor-pointer" 
                        onMouseEnter={() => handleNodeEnter(node)}
                        onMouseLeave={handleNodeLeave}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (onTaskClick) onTaskClick(node);
                        }}
                    >
                         {/* Hit Area */}
                        {renderArrow && (
                            <line 
                                x1={startX + NODE_RADIUS} 
                                y1={centerY} 
                                x2={endX - NODE_RADIUS} 
                                y2={centerY} 
                                stroke="transparent"
                                strokeWidth={12}
                                className="cursor-pointer"
                            />
                        )}
                        
                        {/* Visual Line */}
                        {renderArrow && (
                            <line 
                                x1={startX + NODE_RADIUS} 
                                y1={centerY} 
                                x2={endX - NODE_RADIUS} 
                                y2={centerY} 
                                stroke={strokeColor}
                                strokeWidth={strokeWidth}
                                markerEnd={arrowMarker}
                                className="transition-all duration-300"
                            />
                        )}
                        
                        <text 
                            x={startX + (node.width / 2)} 
                            y={centerY - 10} 
                            fill={isCritical ? "#b91c1c" : "#1e3a8a"} 
                            fontSize="10" 
                            fontWeight="bold"
                            textAnchor="middle"
                            className="select-none pointer-events-none"
                        >
                            {node.name}
                        </text>
                        <text 
                            x={startX + (node.width / 2)} 
                            y={centerY + 16} 
                            fill="#4b5563" 
                            fontSize="9" 
                            textAnchor="middle"
                            className="select-none pointer-events-none"
                        >
                            {node.duration} {t.days}
                        </text>
                    </g>
                );
            })}

            {/* 3. Event Nodes (Circles) */}
            {Array.from(uniqueNodesMap.entries()).map(([key, val]) => {
                const strokeColor = val.isCritical ? "#dc2626" : "#2563eb";
                return (
                    <g key={key}>
                        <circle 
                            cx={val.x} 
                            cy={val.y} 
                            r={NODE_RADIUS} 
                            fill="white" 
                            stroke={strokeColor} 
                            strokeWidth={1.5}
                        />
                        <text 
                            x={val.x} 
                            y={val.y + 24} 
                            fill="#64748b" 
                            fontSize="9" 
                            textAnchor="middle"
                            className="select-none"
                        >
                            {val.time}
                        </text>
                    </g>
                );
            })}
        </g>
      </svg>
    </div>
  );
});

export default Diagram;
