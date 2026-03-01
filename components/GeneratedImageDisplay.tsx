'use client';

import React from 'react';

interface GeneratedImageDisplayProps {
    imageUrl: string | null;
    filename?: string;
    error?: string | null;
}

export default function GeneratedImageDisplay({
    imageUrl,
    filename,
    error,
}: GeneratedImageDisplayProps) {
    if (error) {
        return (
            <div className="card p-5 border-red-500/30">
                <h3 className="text-red-400 font-semibold text-sm mb-2 flex items-center gap-2">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="15" y1="9" x2="9" y2="15" />
                        <line x1="9" y1="9" x2="15" y2="15" />
                    </svg>
                    Generation Failed
                </h3>
                <p className="text-sm text-[#808080]">{error}</p>
            </div>
        );
    }

    if (!imageUrl) return null;

    return (
        <div className="card p-5 animate-fade-in-up">
            <h3 className="text-[#ffa31a] font-semibold text-sm mb-3 flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                </svg>
                Generated Image
            </h3>
            <img
                src={imageUrl}
                alt="Generated"
                className="w-full rounded-lg shadow-lg shadow-black/50"
            />
            {filename && (
                <p className="text-xs text-[#808080] mt-3 text-center italic">{filename}</p>
            )}
        </div>
    );
}
