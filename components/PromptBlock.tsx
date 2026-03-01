'use client';

import React, { useState } from 'react';

interface PromptBlockProps {
    index: number;
    title: string;
    content: string;
    onContentChange: (content: string) => void;
    onGenerate: () => void;
    isGenerating: boolean;
    showGenerateButton?: boolean;
    showDeconstructiveCheckbox?: boolean;
    useDeconstructive?: boolean;
    onToggleDeconstructive?: () => void;
    showReferenceCheckbox?: boolean;
    useReferenceImage?: boolean;
    onToggleReferenceImage?: () => void;
}

export default function PromptBlock({
    index,
    title,
    content,
    onContentChange,
    onGenerate,
    isGenerating,
    showGenerateButton = true,
    showDeconstructiveCheckbox,
    useDeconstructive,
    onToggleDeconstructive,
    showReferenceCheckbox,
    useReferenceImage,
    onToggleReferenceImage,
}: PromptBlockProps) {
    const [copied, setCopied] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(content);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Fallback
            const textarea = document.createElement('textarea');
            textarea.value = content;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const blockColors = [
        'from-[#ffa31a]/10 to-[#1b1b1b]', // deconstructive
        'from-[#808080]/10 to-[#1b1b1b]', // reconstructive
        'from-[#ffa31a]/5 to-[#1b1b1b]',
        'from-[#ffa31a]/5 to-[#1b1b1b]',
        'from-[#ffa31a]/5 to-[#1b1b1b]',
        'from-[#ffa31a]/5 to-[#1b1b1b]',
        'from-[#ffa31a]/5 to-[#1b1b1b]',
    ];

    const accentColors = [
        'text-[#ffa31a]',
        'text-[#808080]',
        'text-[#ffa31a]',
        'text-[#ffa31a]',
        'text-[#ffa31a]',
        'text-[#ffa31a]',
        'text-[#ffa31a]',
    ];

    return (
        <div className={`card p-4 sm:p-5 bg-gradient-to-br ${blockColors[index]} relative group transition-all`}>
            {/* Block number badge */}
            <div
                className={`absolute -top-3 -left-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1b1b1b] border-2 border-[#ffa31a]/50 flex items-center justify-center text-[10px] sm:text-xs font-bold ${accentColors[index]}`}
            >
                {index + 1}
            </div>

            {/* Title */}
            <div className="flex flex-col xs:flex-row items-start xs:items-center justify-between mb-3 pl-5 gap-2">
                <h3 className={`font-bold text-xs sm:text-sm tracking-tight ${accentColors[index]}`}>{title}</h3>
                <div className="flex gap-1.5 sm:gap-2 w-full xs:w-auto">
                    <button
                        onClick={handleCopy}
                        className="btn-secondary flex-1 xs:flex-initial text-[10px] sm:text-xs py-1.5 sm:py-2 flex items-center justify-center gap-1.5"
                        title="Copy to clipboard"
                    >
                        {copied ? (
                            <>
                                <svg width="12" height="12" className="sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <polyline points="20 6 9 17 4 12" />
                                </svg>
                                <span>Copied</span>
                            </>
                        ) : (
                            <>
                                <svg width="12" height="12" className="sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                </svg>
                                <span>Copy</span>
                            </>
                        )}
                    </button>
                    <button
                        onClick={() => setIsEditing(!isEditing)}
                        className="btn-secondary flex-1 xs:flex-initial text-[10px] sm:text-xs py-1.5 sm:py-2 flex items-center justify-center gap-1.5"
                        title="Toggle edit mode"
                    >
                        <svg width="12" height="12" className="sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        <span>{isEditing ? 'Done' : 'Edit'}</span>
                    </button>
                </div>
            </div>

            {/* Content */}
            {isEditing ? (
                <textarea
                    className="textarea-styled min-h-[140px] text-xs sm:text-sm bg-[#1b1b1b] border-[#808080]/30 text-[#ffffff] p-3 leading-relaxed"
                    value={content}
                    onChange={(e) => onContentChange(e.target.value)}
                />
            ) : (
                <div className="text-xs sm:text-sm text-[#808080] leading-relaxed whitespace-pre-wrap bg-[#1b1b1b]/60 rounded-lg p-3 sm:p-4 max-h-60 overflow-y-auto border border-[#808080]/10 font-medium">
                    {content}
                </div>
            )}

            {/* Toggles for options */}
            <div className="flex flex-col xs:flex-row flex-wrap gap-4 xs:gap-6 mt-4">
                {/* Deconstructive toggle */}
                {showDeconstructiveCheckbox && (
                    <label className="flex items-center gap-3 cursor-pointer select-none group/toggle py-1">
                        <div className="toggle-switch">
                            <input
                                type="checkbox"
                                checked={useDeconstructive}
                                onChange={onToggleDeconstructive}
                            />
                            <span className="toggle-slider"></span>
                        </div>
                        <span className="text-[11px] sm:text-xs text-[#808080] group-hover/toggle:text-[#ffa31a] transition-colors font-semibold uppercase tracking-wider">
                            Deconstructive
                        </span>
                    </label>
                )}

                {/* Reference Image toggle */}
                {showReferenceCheckbox && (
                    <label className="flex items-center gap-3 cursor-pointer select-none group/toggle py-1">
                        <div className="toggle-switch">
                            <input
                                type="checkbox"
                                checked={useReferenceImage}
                                onChange={onToggleReferenceImage}
                            />
                            <span className="toggle-slider"></span>
                        </div>
                        <span className="text-[11px] sm:text-xs text-[#808080] group-hover/toggle:text-[#ffa31a] transition-colors font-semibold uppercase tracking-wider">
                            Reference Image
                        </span>
                    </label>
                )}
            </div>

            {/* Generate button */}
            {showGenerateButton && (
                <div className="mt-4 flex justify-end">
                    <button
                        onClick={onGenerate}
                        disabled={isGenerating}
                        className="btn-primary w-full xs:w-auto py-2.5 sm:py-2 text-[11px] sm:text-xs flex items-center justify-center gap-2 shadow-lg shadow-[#ffa31a]/5"
                    >
                        {isGenerating ? (
                            <>
                                <div className="w-3.5 h-3.5 border-2 border-[#1b1b1b]/30 border-t-[#1b1b1b] rounded-full animate-spin" />
                                <span>Generating...</span>
                            </>
                        ) : (
                            <>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                                </svg>
                                <span>Generate Image</span>
                            </>
                        )}
                    </button>
                </div>
            )}
        </div>
    );
}
