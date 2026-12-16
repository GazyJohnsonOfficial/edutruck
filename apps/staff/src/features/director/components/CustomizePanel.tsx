import React, { useState } from 'react';
import {
  GripVertical,
  Eye,
  EyeOff,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  X,
  Columns2,
  Sun,
  LayoutTemplate,
} from 'lucide-react';
import type {
  BentoWidgetConfig,
  BentoWidgetId,
  BentoWidgetSpan} from '../types/school';
import {
  LAYOUT_PRESETS,
} from '../types/school';

interface CustomizePanelProps {
  layout: BentoWidgetConfig[];
  showWelcome: boolean;
  onToggleWelcome: () => void;
  onToggleVisibility: (id: BentoWidgetId) => void;
  onCycleSpan: (id: BentoWidgetId) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onReorder: (fromId: BentoWidgetId, toId: BentoWidgetId) => void;
  onApplyPreset: (widgets: BentoWidgetConfig[]) => void;
  onResetLayout: () => void;
  onClose: () => void;
}

const SPAN_LABELS: Record<BentoWidgetSpan, string> = {
  half: '1/2 Width',
  wide: '7/12 Wide',
  narrow: '5/12 Compact',
  full: 'Full Width',
};

export const CustomizePanel: React.FC<CustomizePanelProps> = ({
  layout,
  showWelcome,
  onToggleWelcome,
  onToggleVisibility,
  onCycleSpan,
  onMoveItem,
  onReorder,
  onApplyPreset,
  onResetLayout,
  onClose,
}) => {
  const [draggedId, setDraggedId] = useState<BentoWidgetId | null>(null);
  const [dragOverId, setDragOverId] = useState<BentoWidgetId | null>(null);

  return (
    <section
      aria-label="Customize Bento Layout"
      className="animate-fade-slide-up mb-4 bg-white rounded-[24px] p-5 shadow-[0_6px_24px_rgba(0,0,0,0.06)] border border-[#FF6A1A]/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/[0.06]">
        <div>
          <h3 className="text-[15px] font-semibold text-[#171717]">
            Customize Dashboard Bento Grid
          </h3>
          <p className="text-[12.5px] text-[#777777] mt-0.5">
            Drag cards directly on the dashboard or pick a preset, resize widths, and toggle visibility below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleWelcome}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
              showWelcome
                ? 'bg-[#FFF3EB] text-[#FF6A1A]'
                : 'bg-[#F3F3F3] text-[#555555] hover:text-[#171717]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>{showWelcome ? 'Welcome Strip: On' : 'Welcome Strip: Off'}</span>
          </button>

          <button
            type="button"
            onClick={onResetLayout}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F3F3F3] hover:bg-[#EAEAEA] text-[12.5px] font-medium text-[#222222] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#191919] hover:bg-[#2E2E2E] text-white text-[12.5px] font-medium transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>

      {/* Layout Presets Row */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#777777] mr-1">
          <LayoutTemplate className="w-3.5 h-3.5" />
          Presets:
        </span>
        {LAYOUT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onApplyPreset(preset.widgets)}
            className="px-3 py-1 rounded-full bg-[#F5F5F5] hover:bg-[#FFF1E8] hover:text-[#C2410C] text-[12px] font-medium text-[#2A2A2A] transition-colors cursor-pointer"
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* Draggable Widget List */}
      <div className="mt-3.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {layout.map((widget, index) => {
          const isOver = dragOverId === widget.id && draggedId !== widget.id;
          return (
            <div
              key={widget.id}
              draggable
              onDragStart={() => setDraggedId(widget.id)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverId(widget.id);
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedId && draggedId !== widget.id) {
                  onReorder(draggedId, widget.id);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border transition-all cursor-grab active:cursor-grabbing ${
                isOver
                  ? 'border-[#FF6A1A] bg-[#FFF5EE]'
                  : widget.visible
                  ? 'border-black/[0.06] bg-[#FAFAFA]'
                  : 'border-black/[0.04] bg-[#F3F3F3] opacity-65'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripVertical className="w-4 h-4 text-[#999999] shrink-0" />
                <span className="text-[13px] font-medium text-[#171717] truncate">
                  {widget.label}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onCycleSpan(widget.id)}
                  title="Cycle card width"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-black/[0.06] hover:bg-[#F0F0F0] text-[11px] font-medium text-[#444444] cursor-pointer"
                >
                  <Columns2 className="w-3 h-3" />
                  <span className="hidden sm:inline">{SPAN_LABELS[widget.span]}</span>
                </button>

                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveItem(index, -1)}
                  aria-label={`Move ${widget.label} earlier`}
                  className="w-7 h-7 rounded-full bg-white border border-black/[0.06] hover:bg-[#F0F0F0] disabled:opacity-35 flex items-center justify-center text-[#444444] cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={index === layout.length - 1}
                  onClick={() => onMoveItem(index, 1)}
                  aria-label={`Move ${widget.label} later`}
                  className="w-7 h-7 rounded-full bg-white border border-black/[0.06] hover:bg-[#F0F0F0] disabled:opacity-35 flex items-center justify-center text-[#444444] cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleVisibility(widget.id)}
                  aria-label={widget.visible ? `Hide ${widget.label}` : `Show ${widget.label}`}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    widget.visible
                      ? 'bg-[#191919] text-white hover:bg-[#333333]'
                      : 'bg-white border border-black/[0.08] text-[#777777] hover:text-[#171717]'
                  }`}
                >
                  {widget.visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
