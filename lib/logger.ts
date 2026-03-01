/**
 * Logger — writes raw/cleaned AI responses and errors to /logs
 */
import fs from 'fs';
import path from 'path';

const LOGS_DIR = path.join(process.cwd(), 'logs');

function ensureLogsDir() {
    if (!fs.existsSync(LOGS_DIR)) {
        fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
}

export function logAnalysis(data: {
    timestamp: string;
    model: string;
    rawResponse: string;
    cleanedResponse?: string;
    parseError?: string;
    success: boolean;
}) {
    ensureLogsDir();
    const filename = `analysis_${data.timestamp.replace(/[:.]/g, '-')}.json`;
    const filepath = path.join(LOGS_DIR, filename);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf-8');
}

export function logGeneration(data: {
    timestamp: string;
    model: string;
    prompt: string;
    includesDeconstructiveReport: boolean;
    includesReferenceImage: boolean;
    success: boolean;
    error?: string;
    outputFile?: string;
}) {
    ensureLogsDir();
    const filename = `generation_${data.timestamp.replace(/[:.]/g, '-')}.json`;
    const filepath = path.join(LOGS_DIR, filename);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf-8');
}
