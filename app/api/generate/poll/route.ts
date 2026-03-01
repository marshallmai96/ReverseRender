import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { pollKieTask, downloadImageAsBase64 } from '@/lib/ai-providers';

export const maxDuration = 30;

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const taskId = searchParams.get('taskId');
        const model = searchParams.get('model') || 'unknown';
        const promptId = searchParams.get('promptId') || 'unknown';
        const attempt = searchParams.get('attempt');

        if (!taskId) {
            return NextResponse.json({ error: 'No taskId provided' }, { status: 400 });
        }

        const result = await pollKieTask(taskId);

        if (result.status === 'success' && result.imageUrl) {
            // Download and save the image
            const { imageBase64, mimeType } = await downloadImageAsBase64(result.imageUrl);

            // Use VN timestamp format (YYMMDD_HHMMSS)
            const now = new Date();
            const vnFormatter = new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Ho_Chi_Minh',
                year: 'numeric', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', second: '2-digit',
                hour12: false
            });
            const parts = vnFormatter.formatToParts(now);
            const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';
            const ts = `${getPart('year').slice(-2)}${getPart('month')}${getPart('day')}_${getPart('hour')}${getPart('minute')}${getPart('second')}`;

            const outputDir = path.join(process.cwd(), 'generated_images');
            if (!fs.existsSync(outputDir)) {
                fs.mkdirSync(outputDir, { recursive: true });
            }

            const ext = mimeType.includes('png') ? 'png' : 'jpg';
            // Use cleaner filename: TS_promptKey_XX.ext
            const attemptSuffix = attempt ? `_${attempt.padStart(2, '0')}` : '';
            const filename = `${ts}_${promptId}${attemptSuffix}.${ext}`;
            const filepath = path.join(outputDir, filename);

            fs.writeFileSync(filepath, Buffer.from(imageBase64, 'base64'));

            // Save metadata
            const metadataPath = path.join(outputDir, `${ts}_${promptId}${attemptSuffix}.json`);
            fs.writeFileSync(
                metadataPath,
                JSON.stringify(
                    {
                        taskId,
                        model,
                        timestamp: ts,
                        attempt: attempt ? parseInt(attempt) : 1,
                        outputFile: filename,
                        sourceUrl: result.imageUrl,
                    },
                    null,
                    2
                )
            );

            return NextResponse.json({
                status: 'success',
                imageUrl: `/api/generate/image/${filename}`,
                filename,
            });
        } else if (result.status === 'failed') {
            return NextResponse.json({
                status: 'failed',
                error: result.error || 'Generation failed',
            });
        }

        // Still pending
        return NextResponse.json({ status: 'pending' });
    } catch (err) {
        console.error('[/api/generate/poll] Unexpected error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
