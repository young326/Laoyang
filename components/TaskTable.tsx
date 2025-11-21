
import React, { useState, useRef, useEffect } from 'react';
import { Task, CalculatedTask, Language } from '../types';
import { translations } from '../utils/i18n';

interface TaskTableProps {
  tasks: CalculatedTask[];
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onAddTask: () => void;
  lang: Language;
}

interface ColumnConfig {
    resource: boolean;
    quantity: boolean;
    dates: boolean;
}

const TaskTable: React.FC<TaskTableProps> = ({ tasks, onUpdateTask, onDeleteTask, onAddTask, lang }) => {
  const [idFilter, setIdFilter] = useState('');
  const [nameFilter, setNameFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'critical', 'non-critical'
  
  // Column Visibility State
  const [showColMenu, setShowColMenu] = useState(false);
  const [columns, setColumns] = useState<ColumnConfig>({
      resource: true,
      quantity: true,
      dates: true
  });
  const colMenuRef = useRef<HTMLDivElement>(null);
  
  const t = translations[lang];

  // Close dropdown when clicking outside
  useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
          if (colMenuRef.current && !colMenuRef.current.contains(event.target as Node)) {
              setShowColMenu(false);
          }
      }
      document.addEventListener("mousedown", handleClickOutside);
      return () => {
          document.removeEventListener("mousedown", handleClickOutside);
      };
  }, []);

  const filteredTasks = tasks.filter(task => {
    const matchId = task.id.toLowerCase().includes(idFilter.toLowerCase());
    const matchName = task.name.toLowerCase().includes(nameFilter.toLowerCase());
    const matchStatus = statusFilter === 'all' 
        ? true 
        : statusFilter === 'critical' ? task.isCritical : !task.isCritical;
    return matchId && matchName && matchStatus;
  });

  const toggleColumn = (key: keyof ColumnConfig) => {
      setColumns(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Helper to format date for input (YYYY-MM-DD)
  const formatDateForInput = (date: Date) => {
      return date.toISOString().split('T')[0];
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-gray-300 text-sm">
      {/* Toolbar for Grid */}
      <div className="h-10 bg-gray-100 border-b border-gray-300 flex items-center px-2 justify-between flex-shrink-0">
        <span className="font-bold text-gray-600 px-2">{t.activities}</span>
        <div className="flex items-center space-x-2">
            {/* Column Toggle Button */}
            <div className="relative" ref={colMenuRef}>
                <button 
                    onClick={() => setShowColMenu(!showColMenu)}
                    className="px-2 py-1 text-xs bg-white border border-gray-300 rounded shadow-sm hover:bg-gray-50 text-gray-700 flex items-center"
                    title={t.toggleCols}
                >
                    <span className="mr-1">👁️</span> {t.cols}
                </button>
                {showColMenu && (
                    <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-300 shadow-lg rounded-md z-50 py-1">
                        <div className="text-[10px] font-bold text-gray-400 px-3 py-1 uppercase">{t.toggleCols}</div>
                        <label className="flex items-center px-3 py-1 hover:bg-gray-100 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={columns.resource} 
                                onChange={() => toggleColumn('resource')}
                                className="mr-2 h-3 w-3"
                            />
                            <span className="text-xs">{t.resource}</span>
                        </label>
                        <label className="flex items-center px-3 py-1 hover:bg-gray-100 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={columns.quantity} 
                                onChange={() => toggleColumn('quantity')}
                                className="mr-2 h-3 w-3"
                            />
                            <span className="text-xs">{t.quantity}</span>
                        </label>
                        <label className="flex items-center px-3 py-1 hover:bg-gray-100 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={columns.dates} 
                                onChange={() => toggleColumn('dates')}
                                className="mr-2 h-3 w-3"
                            />
                            <span className="text-xs">{t.startDate} / {t.endDate}</span>
                        </label>
                    </div>
                )}
            </div>

            <button 
                onClick={onAddTask}
                className="px-2 py-1 text-xs bg-white border border-gray-300 rounded shadow-sm hover:bg-gray-50 text-gray-700 flex items-center"
            >
                <span className="text-green-600 font-bold mr-1">+</span> {t.add}
            </button>
        </div>
      </div>
      
      {/* Filter Bar */}
      <div className="flex items-center space-x-2 p-2 bg-gray-50 border-b border-gray-300 flex-shrink-0">
         <div className="relative">
             <span className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-400 text-[10px]">🔍</span>
             <input 
                type="text" 
                placeholder={t.filterId} 
                className="pl-5 pr-2 py-1 w-16 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                value={idFilter}
                onChange={(e) => setIdFilter(e.target.value)}
             />
         </div>
         <div className="relative flex-1">
             <span className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-400 text-[10px]">🔍</span>
             <input 
                type="text" 
                placeholder={t.filterName} 
                className="pl-5 pr-2 py-1 w-full text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
             />
         </div>
         <select 
            className="py-1 px-2 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 outline-none bg-white text-gray-600"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
         >
             <option value="all">{t.all}</option>
             <option value="critical">{t.critical}</option>
             <option value="non-critical">{t.normal}</option>
         </select>
      </div>

      <div className="flex-1 overflow-auto relative">
        <table className="w-full border-collapse">
          <thead className="bg-gray-100 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="border-r border-b border-gray-300 px-2 py-1 text-left text-xs font-semibold text-gray-600 w-12">{t.filterId}</th>
              <th className="border-r border-b border-gray-300 px-2 py-1 text-left text-xs font-semibold text-gray-600">{t.taskName}</th>
              
              {columns.resource && (
                  <th className="border-r border-b border-gray-300 px-2 py-1 text-left text-xs font-semibold text-gray-600 w-24">{t.res}</th>
              )}

              {columns.dates && (
                  <>
                    <th className="border-r border-b border-gray-300 px-2 py-1 text-center text-xs font-semibold text-gray-600 w-24">{t.startDate}</th>
                    <th className="border-r border-b border-gray-300 px-2 py-1 text-center text-xs font-semibold text-gray-600 w-24">{t.endDate}</th>
                  </>
              )}
              
              {columns.quantity && (
                  <>
                    <th className="border-r border-b border-gray-300 px-2 py-1 text-right text-xs font-semibold text-gray-600 w-16">{t.qty}</th>
                    <th className="border-r border-b border-gray-300 px-2 py-1 text-left text-xs font-semibold text-gray-600 w-12">{t.unit}</th>
                  </>
              )}

              <th className="border-r border-b border-gray-300 px-2 py-1 text-center text-xs font-semibold text-gray-600 w-12">{t.duration}</th>
              <th className="border-r border-b border-gray-300 px-2 py-1 text-left text-xs font-semibold text-gray-600 w-20">{t.predecessors}</th>
              <th className="border-b border-gray-300 px-1 py-1 w-8"></th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.map((task, idx) => (
              <tr key={task.id} className={`group ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-blue-50`}>
                <td className="border-r border-gray-200 px-2 py-1">
                  <input 
                    type="text" 
                    value={task.id}
                    onChange={(e) => onUpdateTask({...task, id: e.target.value})}
                    className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs font-medium text-gray-900"
                  />
                </td>
                <td className="border-r border-gray-200 px-2 py-1 relative">
                   <div className="flex items-center">
                      {task.isMilestone && (
                          <span className="text-purple-600 mr-1 text-xs pointer-events-none select-none" title={t.milestone}>◆</span>
                      )}
                      <input 
                        type="text" 
                        value={task.name}
                        onChange={(e) => onUpdateTask({...task, name: e.target.value})}
                        className={`w-full bg-transparent border-none focus:ring-0 p-0 text-xs ${task.isCritical ? 'text-red-600 font-medium' : 'text-gray-800'}`}
                      />
                   </div>
                </td>

                {columns.resource && (
                  <td className="border-r border-gray-200 px-2 py-1">
                    <input 
                        type="text" 
                        value={task.resource || ''}
                        onChange={(e) => onUpdateTask({...task, resource: e.target.value})}
                        placeholder={t.resPlaceholder}
                        className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-gray-600"
                    />
                  </td>
                )}

                {columns.dates && (
                  <>
                    <td className="border-r border-gray-200 px-2 py-1">
                        <input 
                            type="date" 
                            // If manualStartDate is set, use it. Otherwise, use calculated ES converted to date.
                            value={task.manualStartDate || formatDateForInput(task.startDateObj)}
                            onChange={(e) => onUpdateTask({...task, manualStartDate: e.target.value})}
                            className={`w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-center ${task.manualStartDate ? 'text-blue-600 font-bold' : 'text-gray-500'}`}
                        />
                    </td>
                    <td className="border-r border-gray-200 px-2 py-1">
                        <input 
                            type="date"
                            // If manualEndDate is set, use it. Otherwise, use calculated EF converted to date.
                            value={task.manualEndDate || formatDateForInput(task.endDateObj)}
                            onChange={(e) => onUpdateTask({...task, manualEndDate: e.target.value})}
                            className={`w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-center ${task.manualEndDate ? 'text-blue-600 font-bold' : 'text-gray-500'}`}
                        />
                    </td>
                  </>
                )}

                {columns.quantity && (
                  <>
                    <td className="border-r border-gray-200 px-2 py-1">
                        <input 
                            type="number" 
                            value={task.quantity || 0}
                            onChange={(e) => onUpdateTask({...task, quantity: parseFloat(e.target.value) || 0})}
                            className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-right text-gray-600"
                        />
                    </td>
                    <td className="border-r border-gray-200 px-2 py-1">
                        <input 
                            type="text" 
                            value={task.unit || ''}
                            onChange={(e) => onUpdateTask({...task, unit: e.target.value})}
                            placeholder={t.unitPlaceholder}
                            className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-gray-500"
                        />
                    </td>
                  </>
                )}

                <td className="border-r border-gray-200 px-2 py-1">
                  <input 
                    type="number" 
                    min="0"
                    value={task.duration}
                    onChange={(e) => onUpdateTask({...task, duration: parseInt(e.target.value) || 0})}
                    className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-center text-gray-800"
                    disabled={task.isMilestone}
                  />
                </td>
                <td className="border-r border-gray-200 px-2 py-1">
                  <input 
                    type="text" 
                    value={task.predecessors.join(',')}
                    onChange={(e) => onUpdateTask({
                        ...task, 
                        predecessors: e.target.value.split(',').map(s => s.trim()).filter(s => s !== '')
                    })}
                    className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-gray-600"
                    placeholder={t.predPlaceholder}
                  />
                </td>
                <td className="px-1 text-center">
                    <button 
                        onClick={() => onDeleteTask(task.id)}
                        className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100"
                    >
                        ×
                    </button>
                </td>
              </tr>
            ))}
            {filteredTasks.length === 0 && (
                <tr>
                    <td colSpan={columns.resource && columns.quantity ? 8 : 5} className="text-center py-4 text-gray-400 italic text-xs">
                        {t.noTasks}
                    </td>
                </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="bg-gray-50 border-t border-gray-300 p-1 text-[10px] text-gray-500 text-center flex-shrink-0">
        {filteredTasks.length} {t.items} {tasks.length !== filteredTasks.length && `(${t.filteredFrom} ${tasks.length} ${t.items})`}
      </div>
    </div>
  );
};

export default TaskTable;
