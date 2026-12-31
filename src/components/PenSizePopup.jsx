import React, { useState } from 'react';
import { useValue, DefaultSizeStyle } from 'tldraw';
import { motion, AnimatePresence } from 'motion/react';

const SIZES = [
  { id: 's', label: 'S' },
  { id: 'm', label: 'M' },
  { id: 'l', label: 'L' },
  { id: 'xl', label: 'XL' },
];

import { Pencil } from 'lucide-react';

export const PenSizePopup = ({ editor, activePopup, setActivePopup }) => {
  const currentTool = useValue('tool', () => editor?.getCurrentToolId(), [editor]);
  const currentSize = useValue('size', () => editor?.getSharedStyles().getAsKnownValue(DefaultSizeStyle), [editor]);

  const setSize = (sizeId) => {
    if (!editor) return;
    editor.setStyleForNextShapes(DefaultSizeStyle, sizeId);
    editor.setStyleForSelectedShapes(DefaultSizeStyle, sizeId);
    setActivePopup(null);
  };

  // The draw tool id is 'draw'
  if (!editor || currentTool !== 'draw') {
    if (activePopup === 'size') {
      setTimeout(() => setActivePopup(null), 0);
    }
    return null;
  }

  return (
    <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center">
      <AnimatePresence>
        {activePopup === 'size' && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute bottom-full mb-4 bg-white/90 dark:bg-black/90 backdrop-blur-md p-2 rounded-2xl shadow-lg border border-gray-200 dark:border-white/10 flex gap-2"
          >
            {SIZES.map(s => (
              <button
                key={s.id}
                onClick={() => setSize(s.id)}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
                  currentSize === s.id 
                    ? 'bg-blue-500 text-white' 
                    : 'bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-gray-300'
                }`}
              >
                {s.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setActivePopup(activePopup === 'size' ? null : 'size')}
        className={`bg-white/90 dark:bg-black/90 backdrop-blur-md p-3.5 rounded-full shadow-lg border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors text-gray-700 dark:text-gray-300 ${activePopup === 'size' ? 'ring-2 ring-blue-500' : ''}`}
        title="Pen Size"
      >
        <Pencil size={22} />
      </button>
    </div>
  );
};

