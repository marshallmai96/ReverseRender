import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { createKieTask, ImageGenModel } from '@/lib/ai-providers';
import { logGeneration } from '@/lib/logger';

export const maxDuration = 30;

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const prompt = formData.get('prompt') as string | null;
        const model = formData.get('model') as string | null;
        const deconstructiveReport = formData.get('deconstructiveReport') as string | null;
        const promptId = formData.get('promptId') as string | 'unknown';

        if (!prompt) {
            return NextResponse.json({ error: 'No prompt provided' }, { status: 400 });
        }
        if (!model) {
            return NextResponse.json({ error: 'No model selected' }, { status: 400 });
        }

        // Load master generation prompt
        const masterPromptPath = path.join(process.cwd(), 'prompts', 'master_generate.md');
        let masterPrompt = '';
        if (fs.existsSync(masterPromptPath)) {
            masterPrompt = fs.readFileSync(masterPromptPath, 'utf-8');
        }

        // Build the full generation prompt
        let fullPrompt = masterPrompt + '\n\n--- PROMPT ---\n' + prompt;

        if (deconstructiveReport) {
            fullPrompt += '\n\n--- DECONSTRUCTIVE REPORT ---\n' + deconstructiveReport;
        }

        const timestamp = new Date().toISOString();

        try {
            const { taskId } = await createKieTask(fullPrompt, model as ImageGenModel);

            logGeneration({
                timestamp,
                model,
                prompt: fullPrompt,
                includesDeconstructiveReport: !!deconstructiveReport,
                includesReferenceImage: false,
                success: true,
                outputFile: `taskId:${taskId}`,
            });

            return NextResponse.json({
                success: true,
                taskId,
                promptId,
                fullPrompt,
            });
        } catch (err) {
            const errorMsg = (err as Error).message;
            logGeneration({
                timestamp,
                model,
                prompt: fullPrompt,
                includesDeconstructiveReport: !!deconstructiveReport,
                includesReferenceImage: false,
                success: false,
                error: errorMsg,
            });

            return NextResponse.json({ error: errorMsg }, { status: 502 });
        }
    } catch (err) {
        console.error('[/api/generate] Unexpected error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
