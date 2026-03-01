'use client';

import React, { useRef, useState, DragEvent } from 'react';

interface ImageUploadProps {
    id: string;
    label: string;
    onImageSelect: (file: File, preview: string) => void;
    preview?: string | null;
    compact?: boolean;
}

export default function ImageUpload({
    id,
    label,
    onImageSelect,
    preview,
    compact = false,
}: ImageUploadProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [isDragOver, setIsDragOver] = useState(false);

    const handleFile = (file: File) => {
        const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            alert('Please upload a JPG, PNG, or WEBP image.');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            onImageSelect(file, e.target?.result as string);
        };
        reader.readAsDataURL(file);
    };

    const handleDrop = (e: DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files[0];
        if (file) handleFile(file);
    };

    const handleDragOver = (e: DragEvent) => {
        e.preventDefault();
        setIsDragOver(true);
    };

    return (
        <div className="space-y-2">
            <label className="block text-xs sm:text-sm font-bold text-[#ffa31a] mb-1 sm:mb-2 tracking-tight">{label}</label>
            <div
                className={`upload-zone ${isDragOver ? 'drag-over' : ''} ${compact ? 'py-4 sm:py-6' : 'py-8 sm:py-12'} transition-all active:scale-[0.99]`}
                onClick={() => inputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={() => setIsDragOver(false)}
            >
                {preview ? (
                    <div className="relative p-2 sm:p-4">
                        <img
                            src={preview}
                            alt="Preview"
                            className={`mx-auto rounded-xl object-contain shadow-2xl ${compact ? 'max-h-32 sm:max-h-40' : 'max-h-64 sm:max-h-80'
                                }`}
                        />
                        <div className="absolute inset-x-0 -bottom-2 flex justify-center">
                            <span className="bg-[#ffa31a] text-[#1b1b1b] text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full shadow-lg">
                                Tap to replace
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className={compact ? 'py-2 sm:py-4 px-4' : 'py-6 sm:py-10 px-4'}>
                        <svg
                            className="mx-auto mb-3 sm:mb-4 text-[#ffa31a] opacity-80"
                            width={compact ? 32 : 48}
                            height={compact ? 32 : 48}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                        >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        <p className="text-[#ffffff] font-bold text-sm sm:text-base tracking-tight">
                            {compact ? 'Add Reference' : 'Drop your image here'}
                        </p>
                        <p className="text-[10px] sm:text-xs text-[#808080] mt-1.5 font-medium">
                            JPG • PNG • WEBP
                        </p>
                    </div>
                )}
            </div>
            <input
                id={id}
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                }}
            />
        </div>
    );
}
