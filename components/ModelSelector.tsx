'use client';

import React from 'react';

interface ModelSelectorProps {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string; group?: string }[];
}

export default function ModelSelector({
    id,
    label,
    value,
    onChange,
    options,
}: ModelSelectorProps) {
    // Group options
    const groups = options.reduce(
        (acc, opt) => {
            const group = opt.group || 'Models';
            if (!acc[group]) acc[group] = [];
            acc[group].push(opt);
            return acc;
        },
        {} as Record<string, typeof options>
    );

    return (
        <div>
            <label htmlFor={id} className="block text-sm font-medium text-[#ffa31a] mb-2">
                {label}
            </label>
            <select
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="select-styled w-full"
            >
                {Object.entries(groups).map(([group, opts]) => (
                    <optgroup key={group} label={group}>
                        {opts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </optgroup>
                ))}
            </select>
        </div>
    );
}
