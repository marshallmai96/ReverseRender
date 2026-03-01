import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { analyzeImage } from '@/lib/ai-providers';
import { cleanAndParseJSON } from '@/lib/json-cleaner';
import { logAnalysis } from '@/lib/logger';

export const maxDuration = 120; // 120s timeout

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const imageFile = formData.get('image') as File | null;
        const model = formData.get('model') as string | null;
        const promptSet = (formData.get('promptSet') as string | null) || 'ideate_character';

        if (!imageFile) {
            return NextResponse.json({ error: 'No image provided' }, { status: 400 });
        }
        if (!model) {
            return NextResponse.json({ error: 'No model selected' }, { status: 400 });
        }

        // Read image as base64
        const imageBuffer = Buffer.from(await imageFile.arrayBuffer());
        const imageBase64 = imageBuffer.toString('base64');
        const mimeType = imageFile.type || 'image/jpeg';

        // Load master prompt
        const promptPath = path.join(process.cwd(), 'prompts', promptSet, 'master_analysis.md');
        if (!fs.existsSync(promptPath)) {
            return NextResponse.json(
                { error: `Master analysis prompt not found for set: ${promptSet}` },
                { status: 500 }
            );
        }
        const masterPrompt = fs.readFileSync(promptPath, 'utf-8');

        // Call AI provider
        const timestamp = new Date().toISOString();
        let rawResponse: string;

        try {
            rawResponse = await analyzeImage(imageBase64, mimeType, masterPrompt, model);
        } catch (err) {
            const errorMsg = (err as Error).message;
            logAnalysis({
                timestamp,
                model,
                rawResponse: '',
                parseError: errorMsg,
                success: false,
            });
            return NextResponse.json(
                { error: `AI provider error: ${errorMsg}` },
                { status: 502 }
            );
        }

        // Parse and validate JSON
        const result = cleanAndParseJSON(rawResponse);

        logAnalysis({
            timestamp,
            model,
            rawResponse,
            cleanedResponse: result.cleaned,
            parseError: result.error,
            success: result.success,
        });

        if (result.success && result.data) {
            return NextResponse.json({
                success: true,
                data: result.data,
            });
        } else {
            console.error('[!] AI JSON Parse Failed. Raw Response below:');
            console.log('-------------------------------------------');
            console.log(rawResponse);
            console.log('-------------------------------------------');

            return NextResponse.json({
                success: false,
                error: result.error || 'Failed to parse AI response',
                rawResponse,
            });
        }
    } catch (err) {
        console.error('[/api/analyze] Unexpected error:', err);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
