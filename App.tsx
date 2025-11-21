
import React, { useState, useEffect, useRef } from 'react';
import { Task, CalculatedTask, ViewMode, Language } from './types';
import { calculateCPM } from './utils/cpm';
import TaskTable from './components/TaskTable';
import Diagram, { DiagramHandle } from './components/Diagram';
import { generateSchedule, analyzeRisk } from './services/geminiService';
import { parseProjectXML, exportToXML, downloadFile, generatePkgContent } from './utils/io';
import { translations } from './utils/i18n';

// Initial Demo Data - English
const INITIAL_TASKS_EN: Task[] = [
  { id: '1', name: 'Project Start', duration: 0, predecessors: [], resource: 'PM', quantity: 0, unit: '-', isMilestone: true },
  { id: '2', name: 'Excavation', duration: 5, predecessors: ['1'], resource: 'Earthworks Team', quantity: 5000, unit: 'm3' },
  { id: '3', name: 'Foundation Works', duration: 8, predecessors: ['2'], resource: 'Concrete Team A', quantity: 200, unit: 'm3' },
  { id: '4', name: 'Steel Columns', duration: 6, predecessors: ['3'], resource: 'Steel Fixers', quantity: 50, unit: 'tons' },
  { id: '5', name: 'Floor Decking', duration: 4, predecessors: ['4'], resource: 'Carpenters', quantity: 800, unit: 'm2' },
  { id: '6', name: 'Concrete Pour', duration: 2, predecessors: ['5'], resource: 'Concrete Team B', quantity: 150, unit: 'm3' },
  { id: '7', name: 'Roofing', duration: 10, predecessors: ['6'], resource: 'Roofing Spec.', quantity: 1200, unit: 'm2' },
  { id: '8', name: 'Ext. Cladding', duration: 12, predecessors: ['6'], resource: 'Facade Team', quantity: 600, unit: 'm2' },
  { id: '9', name: 'Windows', duration: 8, predecessors: ['8'], resource: 'Glaziers', quantity: 45, unit: 'pcs' },
  { id: '10', name: 'Project Handover', duration: 0, predecessors: ['7', '9'], resource: 'PM', quantity: 0, unit: '-', isMilestone: true },
];

// Initial Demo Data - Chinese
const INITIAL_TASKS_ZH: Task[] = [
  { id: '1', name: '项目开始', duration: 0, predecessors: [], resource: '项目经理', quantity: 0, unit: '-', isMilestone: true },
  { id: '2', name: '土方开挖', duration: 5, predecessors: ['1'], resource: '土方班组', quantity: 5000, unit: 'm3' },
  { id: '3', name: '基础工程', duration: 8, predecessors: ['2'], resource: '混凝土一队', quantity: 200, unit: 'm3' },
  { id: '4', name: '钢柱安装', duration: 6, predecessors: ['3'], resource: '钢结构班组', quantity: 50, unit: '吨' },
  { id: '5', name: '楼板铺设', duration: 4, predecessors: ['4'], resource: '木工班组', quantity: 800, unit: 'm2' },
  { id: '6', name: '混凝土浇筑', duration: 2, predecessors: ['5'], resource: '混凝土二队', quantity: 150, unit: 'm3' },
  { id: '7', name: '屋面工程', duration: 10, predecessors: ['6'], resource: '防水班组', quantity: 1200, unit: 'm2' },
  { id: '8', name: '外墙装饰', duration: 12, predecessors: ['6'], resource: '幕墙班组', quantity: 600, unit: 'm2' },
  { id: '9', name: '门窗安装', duration: 8, predecessors: ['8'], resource: '门窗班组', quantity: 45, unit: '樘' },
  { id: '10', name: '项目移交', duration: 0, predecessors: ['7', '9'], resource: '项目经理', quantity: 0, unit: '-', isMilestone: true },
];

const App: React.FC = () => {
  const [lang, setLang] = useState<Language>('zh');
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS_ZH);
  const [calculatedTasks, setCalculatedTasks] = useState<CalculatedTask[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.SPLIT);
  const [editingTask, setEditingTask] = useState<{ originalId: string, data: Task } | null>(null);
  
  // Project Start Date (Default to Today)
  const [projectStartDate, setProjectStartDate] = useState(new Date().toISOString().split('T')[0]);

  const t = translations[lang];
  const diagramRef = useRef<DiagramHandle>(null);

  // UI State
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [riskAnalysis, setRiskAnalysis] = useState<string | null>(null);
  
  // Build/Install State
  const [showDeployModal, setShowDeployModal] = useState(false); // Replaces showBuildModal
  const [isBuilding, setIsBuilding] = useState(false); // Track building state inside deploy modal
  const [buildProgress, setBuildProgress] = useState(0);
  
  // File I/O State
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Recalculate CPM whenever tasks or projectStartDate changes
  useEffect(() => {
    const result = calculateCPM(tasks, projectStartDate);
    setCalculatedTasks(result);
  }, [tasks, projectStartDate]);

  const handleAddTask = () => {
    const newId = (Math.max(...tasks.map(t => parseInt(t.id) || 0)) + 1).toString(); 
    setTasks([...tasks, { id: newId, name: t.newTask, duration: 5, predecessors: [], resource: '', quantity: 0, unit: '' }]);
  };

  // Update task from TaskTable (using ID match)
  const handleUpdateTask = (updatedTask: Task) => {
    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
  };

  // Save task from Edit Modal (handles ID change)
  const handleSaveEditedTask = () => {
      if (!editingTask) return;
      
      const { originalId, data } = editingTask;
      
      setTasks(prev => prev.map(t => {
          if (t.id === originalId) {
              return data;
          }
          // Also update predecessors references in other tasks if ID changed
          if (originalId !== data.id && t.predecessors.includes(originalId)) {
             return {
                 ...t,
                 predecessors: t.predecessors.map(p => p === originalId ? data.id : p)
             };
          }
          return t;
      }));
      setEditingTask(null);
  };

  const handleDeleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  const handleTaskClick = (task: Task) => {
      setEditingTask({ originalId: task.id, data: { ...task } });
  };

  const handleGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    setAiError(null);
    try {
      const generatedTasks = await generateSchedule(aiPrompt, lang);
      setTasks(generatedTasks);
      setShowAiModal(false);
    } catch (err: any) {
        setAiError(err.message || "AI Generation Failed");
    } finally {
      setIsGenerating(false);
    }
  };
  
  const handleRiskAnalysis = async () => {
      setIsGenerating(true);
      const analysis = await analyzeRisk(calculatedTasks, lang);
      setRiskAnalysis(analysis);
      setIsGenerating(false);
  };

  const toggleLanguage = () => {
      const newLang = lang === 'zh' ? 'en' : 'zh';
      setLang(newLang);
  };

  // --- File I/O Handlers ---

  const triggerFileUpload = () => {
      fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
          const content = event.target?.result as string;
          try {
              if (file.name.endsWith('.xml')) {
                  const parsedTasks = parseProjectXML(content);
                  if (parsedTasks.length > 0) {
                      setTasks(parsedTasks);
                      setShowImportModal(false);
                  } else {
                      alert(t.noTasksXml);
                  }
              } else if (file.name.endsWith('.json')) {
                  const parsedTasks = JSON.parse(content);
                  if (Array.isArray(parsedTasks)) {
                      setTasks(parsedTasks);
                      setShowImportModal(false);
                  }
              } else {
                  alert(t.unsupportedFormat);
              }
          } catch (err) {
              console.error(err);
              alert(t.failedParse);
          }
      };
      reader.readAsText(file);
      e.target.value = '';
  };

  const handleExportData = (format: 'json' | 'xml') => {
      if (format === 'json') {
          const content = JSON.stringify(tasks, null, 2);
          downloadFile(content, 'schedule.json', 'application/json');
      } else {
          const content = exportToXML(tasks);
          downloadFile(content, 'project.xml', 'text/xml');
      }
  };

  const handleExportVisual = (type: 'pdf' | 'img' | 'svg') => {
      if (viewMode === ViewMode.TABLE) {
          alert("Please switch to Diagram view to export visuals.");
          return;
      }
      if (!diagramRef.current) return;

      if (type === 'pdf') {
          diagramRef.current.print();
      } else if (type === 'img') {
          diagramRef.current.exportImage();
      } else if (type === 'svg') {
          diagramRef.current.exportSVG();
      }
      setShowExportModal(false);
  };

  // Create Task (e.g. from Drawing in Diagram)
  // Currently Diagram component handles visual dragging, but a full 'Draw Task' mode 
  // would require passing a handler here to add a new task.
  // For now, we just have the handleAddTask from table.

  const handleDownloadClient = () => {
      setIsBuilding(true);
      setBuildProgress(0);
      
      let progress = 0;
      const interval = setInterval(() => {
          progress += Math.random() * 15;
          if (progress >= 100) {
              progress = 100;
              clearInterval(interval);
              setBuildProgress(100);
              
              setTimeout(() => {
                  const pkgContent = generatePkgContent(lang);
                  downloadFile(pkgContent, 'ZebraPlan_Installer.pkg', 'application/octet-stream');
                  setIsBuilding(false);
                  // Don't close modal immediately so they can see completion
              }, 500);
          } else {
            setBuildProgress(progress);
          }
      }, 250);
  };

  return (
    <div className="flex flex-col h-screen bg-gray-100 font-sans text-gray-900 overflow-hidden">
      
      {/* Web App Header */}
      <div className="h-14 bg-white border-b border-gray-200 flex items-center px-4 justify-between shadow-sm print:hidden">
        <div className="flex items-center space-x-3">
            <div className="bg-blue-600 text-white p-1.5 rounded-md">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
            </div>
            <h1 className="text-lg font-bold text-gray-800 tracking-tight">{t.title}</h1>
        </div>
        
        <div className="flex items-center space-x-4">
             {/* Project Start Date */}
             <div className="flex items-center bg-gray-50 rounded px-3 py-1 border border-gray-300">
                <span className="text-[10px] text-gray-500 mr-2 uppercase font-bold">{t.projectStart}</span>
                <input 
                    type="date" 
                    value={projectStartDate}
                    onChange={(e) => setProjectStartDate(e.target.value)}
                    className="text-xs text-gray-700 border-none outline-none bg-transparent cursor-pointer"
                />
            </div>

            <button 
                onClick={toggleLanguage}
                className="text-xs font-medium text-gray-600 hover:text-blue-600 px-3 py-1.5 rounded hover:bg-gray-100 border border-transparent hover:border-gray-200 transition-all"
            >
                {lang === 'zh' ? 'EN / 中' : '中 / EN'}
            </button>
        </div>
      </div>

      {/* Main Toolbar - Hidden when printing */}
      <div className="h-12 bg-white border-b border-gray-200 flex items-center px-4 justify-between print:hidden">
        <div className="flex items-center space-x-1">
            {/* View Switcher */}
            <div className="flex bg-gray-100 rounded p-0.5 border border-gray-200 mr-4">
                <button 
                    onClick={() => setViewMode(ViewMode.TABLE)}
                    className={`px-3 py-1.5 text-xs rounded-sm transition-all ${viewMode === ViewMode.TABLE ? 'bg-white shadow-sm text-blue-700 font-bold' : 'text-gray-500 hover:text-gray-800'}`}
                >
                    {t.grid}
                </button>
                <button 
                    onClick={() => setViewMode(ViewMode.SPLIT)}
                    className={`px-3 py-1.5 text-xs rounded-sm transition-all ${viewMode === ViewMode.SPLIT ? 'bg-white shadow-sm text-blue-700 font-bold' : 'text-gray-500 hover:text-gray-800'}`}
                >
                    {t.split}
                </button>
                <button 
                    onClick={() => setViewMode(ViewMode.DIAGRAM)}
                    className={`px-3 py-1.5 text-xs rounded-sm transition-all ${viewMode === ViewMode.DIAGRAM ? 'bg-white shadow-sm text-blue-700 font-bold' : 'text-gray-500 hover:text-gray-800'}`}
                >
                    {t.diagram}
                </button>
            </div>

            <div className="h-6 w-px bg-gray-200 mx-2"></div>

            {/* I/O Buttons */}
            <button 
                onClick={() => setShowImportModal(true)}
                className="flex items-center px-3 py-1.5 bg-white border border-gray-300 rounded hover:bg-blue-50 text-xs font-medium text-gray-700 shadow-sm transition-colors"
            >
                <span className="mr-1">📂</span> {t.import}
            </button>
             <button 
                onClick={() => setShowExportModal(true)}
                className="flex items-center px-3 py-1.5 bg-white border border-gray-300 rounded hover:bg-blue-50 text-xs font-medium text-gray-700 shadow-sm transition-colors ml-1"
            >
                <span className="mr-1">💾</span> {t.save}
            </button>

            {/* Direct Export Buttons (Visible in Diagram/Split) */}
            {(viewMode !== ViewMode.TABLE) && (
                <>
                    <div className="h-6 w-px bg-gray-200 mx-2"></div>
                    <button 
                        onClick={() => handleExportVisual('img')}
                        className="flex items-center px-3 py-1.5 bg-white border border-gray-300 rounded hover:bg-blue-50 text-xs font-medium text-gray-700 shadow-sm transition-colors"
                        title={t.exportImg}
                    >
                        <span className="mr-1">🖼️</span> {t.btnImage}
                    </button>
                    <button 
                        onClick={() => handleExportVisual('pdf')}
                        className="flex items-center px-3 py-1.5 bg-white border border-gray-300 rounded hover:bg-blue-50 text-xs font-medium text-gray-700 shadow-sm transition-colors ml-1"
                        title={t.exportPdf}
                    >
                        <span className="mr-1">📄</span> {t.btnPdf}
                    </button>
                </>
            )}

            <div className="h-6 w-px bg-gray-200 mx-2"></div>

            {/* AI Buttons */}
            <button 
                onClick={() => setShowAiModal(true)}
                className="flex items-center px-3 py-1.5 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded hover:from-indigo-100 hover:to-blue-100 text-xs font-medium text-indigo-700 shadow-sm transition-colors"
            >
                <span className="mr-1">✨</span> {t.aiSchedule}
            </button>
            <button 
                onClick={handleRiskAnalysis}
                className="flex items-center px-3 py-1.5 bg-white border border-gray-300 rounded hover:bg-blue-50 text-xs font-medium text-gray-700 shadow-sm transition-colors ml-1"
            >
                {isGenerating ? <span className="animate-spin mr-1">↻</span> : <span className="mr-1">🛡️</span>}
                {t.riskAnalysis}
            </button>
        </div>

        {/* Build Button (Now Deployment Modal) */}
         <button 
            onClick={() => setShowDeployModal(true)}
            className="flex items-center px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded text-xs font-medium shadow-sm transition-colors"
        >
            <svg className="w-3 h-3 mr-1.5" fill="currentColor" viewBox="0 0 20 20"><path d="M2 10a8 8 0 018-8v8h8a8 8 0 11-16 0z" /><path d="M12 2.252A8.014 8.014 0 0117.748 8H12V2.252z" /></svg>
            {t.install}
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden flex relative">
        {viewMode === ViewMode.TABLE && (
            <div className="w-full h-full print:hidden">
                <TaskTable 
                    tasks={calculatedTasks} 
                    onUpdateTask={handleUpdateTask} 
                    onDeleteTask={handleDeleteTask} 
                    onAddTask={handleAddTask}
                    lang={lang}
                />
            </div>
        )}
        {viewMode === ViewMode.DIAGRAM && (
            <div className="w-full h-full">
                <Diagram 
                    ref={diagramRef} 
                    tasks={calculatedTasks} 
                    lang={lang} 
                    onTaskClick={handleTaskClick} 
                    projectStartDate={projectStartDate}
                />
            </div>
        )}
        {viewMode === ViewMode.SPLIT && (
            <>
                <div className="w-2/5 h-full border-r border-gray-300 print:hidden">
                    <TaskTable 
                        tasks={calculatedTasks} 
                        onUpdateTask={handleUpdateTask} 
                        onDeleteTask={handleDeleteTask} 
                        onAddTask={handleAddTask}
                        lang={lang}
                    />
                </div>
                <div className="w-3/5 h-full print:w-full print:h-full print:absolute print:left-0 print:top-0">
                    <Diagram 
                        ref={diagramRef} 
                        tasks={calculatedTasks} 
                        lang={lang} 
                        onTaskClick={handleTaskClick}
                        projectStartDate={projectStartDate}
                    />
                </div>
            </>
        )}
      </div>

      {/* Hidden File Input */}
      <input 
          type="file" 
          accept=".xml,.json" 
          ref={fileInputRef} 
          className="hidden"
          onChange={handleFileChange}
      />

      {/* Modals */}
      
      {/* 1. Edit Task Modal */}
      {editingTask && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
            <div className="bg-white rounded-lg shadow-xl w-96 border border-gray-300 flex flex-col max-h-[90vh]">
                <div className="bg-gray-100 px-4 py-3 border-b border-gray-200 flex justify-between items-center rounded-t-lg">
                    <h3 className="text-sm font-bold text-gray-700">{t.editTask}</h3>
                    <button onClick={() => setEditingTask(null)} className="text-gray-400 hover:text-gray-600">×</button>
                </div>
                <div className="p-4 space-y-3 overflow-y-auto">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1">{t.filterId}</label>
                        <input 
                            type="text" 
                            value={editingTask.data.id} 
                            onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, id: e.target.value}})}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1">{t.taskName}</label>
                        <input 
                            type="text" 
                            value={editingTask.data.name} 
                            onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, name: e.target.value}})}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    
                    {/* Milestone Checkbox */}
                    <div className="flex items-center space-x-2 py-1">
                        <input 
                            type="checkbox"
                            id="milestone-check"
                            checked={editingTask.data.isMilestone || false}
                            onChange={e => {
                                const isMilestone = e.target.checked;
                                setEditingTask({
                                    ...editingTask, 
                                    data: {
                                        ...editingTask.data, 
                                        isMilestone,
                                        duration: isMilestone ? 0 : (editingTask.data.duration === 0 ? 1 : editingTask.data.duration)
                                    }
                                });
                            }}
                            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <label htmlFor="milestone-check" className="text-xs font-bold text-gray-700 select-none cursor-pointer">
                            {t.milestone}
                        </label>
                    </div>

                    {/* Date Constraint Inputs */}
                    <div className="flex space-x-2 bg-blue-50 p-2 rounded border border-blue-100">
                        <div className="flex-1">
                             <label className="block text-xs font-bold text-blue-600 mb-1">{t.startDate}</label>
                             <input 
                                type="date"
                                value={editingTask.data.manualStartDate || ''}
                                onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, manualStartDate: e.target.value}})}
                                className="w-full border border-blue-200 rounded px-2 py-1 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                             />
                        </div>
                        <div className="flex-1">
                             <label className="block text-xs font-bold text-blue-600 mb-1">{t.endDate}</label>
                             <input 
                                type="date"
                                value={editingTask.data.manualEndDate || ''}
                                onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, manualEndDate: e.target.value}})}
                                className="w-full border border-blue-200 rounded px-2 py-1 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                             />
                        </div>
                    </div>

                    <div className="flex space-x-2">
                         <div className="flex-1">
                            <label className="block text-xs font-bold text-gray-500 mb-1">{t.duration}</label>
                            <input 
                                type="number" 
                                value={editingTask.data.duration} 
                                onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, duration: parseInt(e.target.value) || 0}})}
                                className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                disabled={editingTask.data.isMilestone}
                            />
                         </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1">{t.predecessors}</label>
                        <input 
                            type="text" 
                            value={editingTask.data.predecessors.join(', ')} 
                            onChange={e => setEditingTask({
                                ...editingTask, 
                                data: {
                                    ...editingTask.data, 
                                    predecessors: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                                }
                            })}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="e.g. 1, 2"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 mb-1">{t.resource}</label>
                        <input 
                            type="text" 
                            value={editingTask.data.resource || ''} 
                            onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, resource: e.target.value}})}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    <div className="flex space-x-2">
                         <div className="flex-1">
                            <label className="block text-xs font-bold text-gray-500 mb-1">{t.qty}</label>
                            <input 
                                type="number" 
                                value={editingTask.data.quantity || 0} 
                                onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, quantity: parseFloat(e.target.value) || 0}})}
                                className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                         </div>
                         <div className="w-1/3">
                            <label className="block text-xs font-bold text-gray-500 mb-1">{t.unit}</label>
                            <input 
                                type="text" 
                                value={editingTask.data.unit || ''} 
                                onChange={e => setEditingTask({...editingTask, data: {...editingTask.data, unit: e.target.value}})}
                                className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                         </div>
                    </div>
                </div>
                <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 flex justify-end space-x-2 rounded-b-lg">
                    <button 
                        onClick={() => setEditingTask(null)}
                        className="px-3 py-1 text-xs text-gray-600 hover:bg-gray-100 rounded border border-gray-300"
                    >
                        {t.cancel}
                    </button>
                    <button 
                        onClick={handleSaveEditedTask}
                        className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 shadow-sm"
                    >
                        {t.saveChanges}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* 2. AI Schedule Modal */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
            <div className="bg-white rounded-lg shadow-xl w-96 p-4 border border-gray-300">
                <h3 className="text-sm font-bold text-gray-800 mb-2 flex items-center">
                    <span className="mr-2">✨</span> {t.aiModalTitle}
                </h3>
                <p className="text-xs text-gray-500 mb-3">{t.aiModalDesc}</p>
                <textarea 
                    className="w-full border border-gray-300 rounded p-2 text-sm h-32 mb-3 focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder={t.aiPromptPlaceholder}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                />
                {aiError && <div className="text-xs text-red-500 mb-2">{aiError}</div>}
                <div className="flex justify-end space-x-2">
                    <button 
                        onClick={() => setShowAiModal(false)}
                        className="px-3 py-1 text-xs text-gray-600 hover:bg-gray-100 rounded border border-gray-200"
                    >
                        {t.cancel}
                    </button>
                    <button 
                        onClick={handleGenerate}
                        disabled={isGenerating}
                        className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 shadow-sm disabled:opacity-50 flex items-center"
                    >
                        {isGenerating && <span className="animate-spin mr-1">↻</span>}
                        {t.generate}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* 3. Risk Analysis Result Modal */}
      {riskAnalysis && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
             <div className="bg-white rounded-lg shadow-xl w-[500px] max-h-[80vh] flex flex-col p-4 border border-gray-300">
                <h3 className="text-sm font-bold text-gray-800 mb-2 flex items-center">
                    <span className="mr-2">🛡️</span> {t.riskTitle}
                </h3>
                <div className="flex-1 overflow-auto text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 p-3 rounded border border-gray-200">
                    {riskAnalysis}
                </div>
                <div className="mt-3 flex justify-end">
                    <button 
                        onClick={() => setRiskAnalysis(null)}
                        className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 shadow-sm"
                    >
                        {t.close}
                    </button>
                </div>
             </div>
        </div>
      )}

      {/* 4. Import Modal */}
      {showImportModal && (
          <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
             <div className="bg-white rounded-lg shadow-xl w-80 p-4 border border-gray-300">
                <h3 className="text-sm font-bold text-gray-800 mb-4">{t.importTitle}</h3>
                <div className="flex flex-col space-y-2">
                    <button 
                        onClick={triggerFileUpload}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex items-center transition-colors"
                    >
                        <span className="mr-2">📄</span> {t.uploadBtn}
                    </button>
                </div>
                 <div className="mt-4 flex justify-end">
                    <button 
                        onClick={() => setShowImportModal(false)}
                        className="px-3 py-1 text-xs text-gray-600 hover:bg-gray-100 rounded"
                    >
                        {t.cancel}
                    </button>
                </div>
             </div>
          </div>
      )}

      {/* 5. Export/Save Modal */}
      {showExportModal && (
          <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
             <div className="bg-white rounded-lg shadow-xl w-80 p-4 border border-gray-300">
                <h3 className="text-sm font-bold text-gray-800 mb-2">{t.saveTitle}</h3>
                
                {/* Section: Data */}
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 mt-2">{t.exportSectionData}</div>
                <div className="flex flex-col space-y-2 mb-4">
                     <button 
                        onClick={() => handleExportData('json')}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex items-center transition-colors"
                    >
                        <span className="mr-2">JSON</span> {t.downloadJson}
                    </button>
                    <button 
                        onClick={() => handleExportData('xml')}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex items-center transition-colors"
                    >
                        <span className="mr-2">XML</span> {t.downloadXml}
                    </button>
                </div>

                {/* Section: Visuals */}
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">{t.exportSectionVisual}</div>
                <div className="flex flex-col space-y-2">
                     <button 
                        onClick={() => handleExportVisual('pdf')}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex items-center transition-colors"
                    >
                        <span className="mr-2">📄</span> {t.exportPdf}
                    </button>
                    <button 
                        onClick={() => handleExportVisual('img')}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex items-center transition-colors"
                    >
                        <span className="mr-2">🖼️</span> {t.exportImg}
                    </button>
                    <button 
                        onClick={() => handleExportVisual('svg')}
                        className="px-3 py-2 text-xs bg-gray-100 hover:bg-blue-50 border border-gray-300 rounded text-left flex flex-col items-start transition-colors"
                    >
                        <div className="flex items-center">
                            <span className="mr-2">✏️</span> {t.exportVisio}
                        </div>
                        <span className="text-[9px] text-gray-400 ml-6">{t.visioHint}</span>
                    </button>
                </div>

                 <div className="mt-4 flex justify-end">
                    <button 
                        onClick={() => setShowExportModal(false)}
                        className="px-3 py-1 text-xs text-gray-600 hover:bg-gray-100 rounded"
                    >
                        {t.cancel}
                    </button>
                </div>
             </div>
          </div>
      )}

      {/* 6. New Deployment Modal (Replaces old Build Modal) */}
      {showDeployModal && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 backdrop-blur-sm print:hidden">
              <div className="bg-white rounded-lg shadow-2xl w-[600px] p-0 border border-gray-300 overflow-hidden">
                  {/* Header */}
                  <div className="bg-gray-100 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                      <h3 className="text-lg font-bold text-gray-800">{t.deployTitle}</h3>
                      <button onClick={() => setShowDeployModal(false)} className="text-gray-400 hover:text-gray-600">×</button>
                  </div>
                  
                  <div className="p-6 flex space-x-6">
                      {/* Method 1: Web */}
                      <div className="flex-1 bg-blue-50 rounded-lg p-4 border border-blue-100">
                          <div className="flex items-center mb-3">
                              <span className="text-2xl mr-2">🌐</span>
                              <h4 className="font-bold text-blue-800 text-sm">{t.deployWebTitle}</h4>
                          </div>
                          <p className="text-xs text-blue-700 mb-3">{t.deployWebDesc}</p>
                          <ol className="text-xs text-blue-600 list-decimal list-inside space-y-1.5 mb-3 pl-1">
                              <li>{t.deployWebStep1}</li>
                              <li>{t.deployWebStep2}</li>
                          </ol>
                          <div className="text-[10px] bg-white p-2 rounded text-gray-500 border border-blue-100">
                              {t.deployWebHint}
                          </div>
                      </div>

                      {/* Method 2: Client */}
                      <div className="flex-1 bg-gray-50 rounded-lg p-4 border border-gray-200 flex flex-col">
                          <div className="flex items-center mb-3">
                              <span className="text-2xl mr-2">🖥️</span>
                              <h4 className="font-bold text-gray-800 text-sm">{t.deployClientTitle}</h4>
                          </div>
                          <p className="text-xs text-gray-600 mb-4 flex-grow">{t.deployClientDesc}</p>
                          
                          {/* Build Simulation UI inside the Client Card */}
                          {isBuilding ? (
                              <div className="mt-auto">
                                  <div className="w-full bg-gray-200 rounded-full h-1.5 mb-2">
                                      <div className="bg-gray-800 h-1.5 rounded-full transition-all duration-300" style={{ width: `${buildProgress}%` }}></div>
                                  </div>
                                  <span className="text-[10px] text-gray-500">{buildProgress < 100 ? t.signing : t.saved}</span>
                              </div>
                          ) : (
                              <button 
                                  onClick={handleDownloadClient}
                                  className="mt-auto w-full py-2 bg-gray-800 hover:bg-gray-700 text-white rounded text-xs font-medium shadow-sm transition-colors flex items-center justify-center"
                              >
                                  <svg className="w-3 h-3 mr-1.5" fill="currentColor" viewBox="0 0 20 20"><path d="M2 10a8 8 0 018-8v8h8a8 8 0 11-16 0z" /><path d="M12 2.252A8.014 8.014 0 0117.748 8H12V2.252z" /></svg>
                                  {t.deployClientBtn}
                              </button>
                          )}
                      </div>
                  </div>
              </div>
          </div>
      )}

    </div>
  );
};

export default App;
    