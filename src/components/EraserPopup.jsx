import React, { useEffect } from 'react';
import { useValue } from 'tldraw';
import { motion, AnimatePresence } from 'motion/react';
import { PenTool, MousePointerSquareDashed, Trash2, Eraser } from 'lucide-react';

export const EraserPopup = ({ editor, activePopup, setActivePopup }) => {
  const currentTool = useValue('tool', () => editor?.getCurrentToolId(), [editor]);

  const setManualEraser = () => {
    if (!editor) return;
    editor.setCurrentTool('eraser');
    setActivePopup(null);
  };

  const setObjectEraser = () => {
    if (!editor) return;
    editor.setCurrentTool('eraser');
    setActivePopup(null);
  };

  const clearBoard = () => {
    if (!editor) return;
    const shapeIds = Array.from(editor.getCurrentPageShapeIds());
    editor.deleteShapes(shapeIds);
    setActivePopup(null);
  };

  // Close the popup if the eraser tool is deselected
  useEffect(() => {
    if (currentTool !== 'eraser' && activePopup === 'eraser') {
      setActivePopup(null);
    }
  }, [currentTool, activePopup, setActivePopup]);

  // Only show the toggle button if the eraser tool is active
  if (!editor || currentTool !== 'eraser') {
    return null;
  }

  return (
    <div className="absolute bottom-20 left-1/2 ml-16 translate-x-4 z-[9999] flex flex-col items-center">
      <AnimatePresence>
        {activePopup === 'eraser' && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute bottom-full mb-4 bg-white/90 dark:bg-black/90 backdrop-blur-md p-2.5 rounded-2xl shadow-lg border border-gray-200 dark:border-white/10 flex flex-col gap-2 w-36"
          >
            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 self-center tracking-widest uppercase mb-1">Erase Mode</span>
            
            <button onClick={setManualEraser} className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-zinc-800/80 hover:bg-blue-500 hover:text-white dark:hover:bg-blue-500 dark:hover:text-white rounded-xl transition-all shadow-sm w-full text-left">
              <PenTool size={14} /> Manual
            </button>
            
            <button onClick={setObjectEraser} className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-zinc-800/80 hover:bg-blue-500 hover:text-white dark:hover:bg-blue-500 dark:hover:text-white rounded-xl transition-all shadow-sm w-full text-left">
              <MousePointerSquareDashed size={14} /> Object
            </button>
            
            <div className="h-px w-full bg-gray-200 dark:bg-white/10 my-0.5"></div>
            
            <button onClick={clearBoard} className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-600 hover:text-white dark:hover:bg-red-600 dark:hover:text-white rounded-xl transition-all shadow-sm w-full text-left">
              <Trash2 size={14} /> Clear All
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setActivePopup(activePopup === 'eraser' ? null : 'eraser')}
        className={`bg-white/90 dark:bg-black/90 backdrop-blur-md p-3.5 rounded-full shadow-lg border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors text-gray-700 dark:text-gray-300 ${activePopup === 'eraser' ? 'ring-2 ring-blue-500' : ''}`}
        title="Advanced Eraser Options"
      >
        <Eraser size={22} />
      </button>
    </div>
  );
};
