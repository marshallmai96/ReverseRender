'use client';

import React from 'react';

interface LoadingOverlayProps {
    message?: string;
}

export default function LoadingOverlay({ message = 'Processing...' }: LoadingOverlayProps) {
    return (
        <div className="fixed inset-0 bg-[#1b1b1b]/80 backdrop-blur-sm z-40 flex items-center justify-center">
            <div className="card p-8 flex flex-col items-center gap-4 animate-pulse-glow">
                <div className="spinner" />
                <p className="text-[#ffa31a] font-medium text-sm">{message}</p>
                <p className="text-[#808080] text-xs">This may take up to 2 minutes</p>
            </div>
        </div>
    );
}
