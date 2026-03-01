import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const HISTORY_ROOT = path.join(process.cwd(), 'public', 'history');

// Ensure root exists
if (!fs.existsSync(HISTORY_ROOT)) {
    fs.mkdirSync(HISTORY_ROOT, { recursive: true });
}

function getVNTimestamp() {
    const now = new Date();
    // Use Intl to get parts in VN timezone
    const formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });

    const parts = formatter.formatToParts(now);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';

    // en-GB format gives: DD/MM/YYYY, HH:mm:ss
    const year = getPart('year').slice(-2);
    return `${year}${getPart('month')}${getPart('day')}_${getPart('hour')}${getPart('minute')}${getPart('second')}`;
}

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const sessionId = searchParams.get('sessionId');

        if (!fs.existsSync(HISTORY_ROOT)) return NextResponse.json({ history: [] });

        if (sessionId) {
            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

            const metadataPath = path.join(sessionDir, 'metadata.json');
            let metadata = {};
            if (fs.existsSync(metadataPath)) {
                metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
            }

            // List all files except metadata and history.txt
            const files = fs.readdirSync(sessionDir)
                .filter(f => !['metadata.json', 'history.txt'].includes(f) && !f.endsWith('.json')) // Hide individual asset jsons if any
                .map(f => {
                    const assetMetadata = (metadata as any).assets?.[f] || {};
                    return {
                        id: f,
                        url: `/history/${sessionId}/${f}`,
                        filename: f,
                        ...assetMetadata
                    };
                });

            return NextResponse.json({ metadata, assets: files });
        }

        const dirs = fs.readdirSync(HISTORY_ROOT);
        const history = dirs
            .filter(dir => fs.statSync(path.join(HISTORY_ROOT, dir)).isDirectory())
            .map(dir => {
                const metadataPath = path.join(HISTORY_ROOT, dir, 'metadata.json');
                if (fs.existsSync(metadataPath)) {
                    try {
                        return JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                    } catch (e) {
                        return { id: dir, error: 'Failed to parse metadata' };
                    }
                }
                return { id: dir };
            })
            // Sort by ID (timestamp) descending
            .sort((a, b) => b.id.localeCompare(a.id));

        return NextResponse.json({ history });
    } catch (error) {
        console.error('History GET error:', error);
        return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const type = formData.get('type') as string;

        if (type === 'init') {
            const analysisModel = formData.get('analysisModel') as string;
            const analysisData = formData.get('analysisData') as string; // JSON string
            const imageFile = formData.get('image') as File | null;
            const imageGenModel = formData.get('imageGenModel') as string;

            const ts = getVNTimestamp();
            const sessionDir = path.join(HISTORY_ROOT, ts);
            fs.mkdirSync(sessionDir, { recursive: true });

            // Save original image
            let originalFilename = '';
            if (imageFile) {
                const ext = imageFile.name.split('.').pop() || 'jpg';
                originalFilename = `${ts}_original.${ext}`;
                const buffer = Buffer.from(await imageFile.arrayBuffer());
                fs.writeFileSync(path.join(sessionDir, originalFilename), buffer);
            }

            // Create metadata.json
            const metadata = {
                id: ts,
                timestamp: new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }),
                analysisModel,
                analysisData: JSON.parse(analysisData),
                sourceImagePreview: originalFilename ? `/history/${ts}/${originalFilename}` : undefined,
                imageGenModel,
                folderName: ts
            };
            fs.writeFileSync(path.join(sessionDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

            // Create history.txt
            const historyText = `--- Session: ${ts} ---\nTime: ${metadata.timestamp}\nModel: ${analysisModel}\n\nDeconstructive Report:\n${metadata.analysisData.deconstructive_report}\n\nPrompts:\nRe-constructive: ${metadata.analysisData.reconstructive_prompt}\nCreative 1: ${metadata.analysisData.creative_prompt_3}\nCreative 2: ${metadata.analysisData.creative_prompt_4}\nCreative 3: ${metadata.analysisData.creative_prompt_5}\nCreative 4: ${metadata.analysisData.creative_prompt_6}\n\n`;
            fs.writeFileSync(path.join(sessionDir, 'history.txt'), historyText);

            return NextResponse.json({ success: true, id: ts, metadata });
        }

        if (type === 'save_asset') {
            const sessionId = formData.get('sessionId') as string;
            const blockIndex = formData.get('blockIndex') as string;
            const attempt = formData.get('attempt') as string;
            const imageUrl = formData.get('imageUrl') as string;
            const originalFilename = formData.get('filename') as string; // The filename in generated_images/
            const prompt = formData.get('prompt') as string;
            const taskId = formData.get('taskId') as string | null;

            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) {
                return NextResponse.json({ error: 'Session not found' }, { status: 404 });
            }

            // Copy and save image from generated_images
            const assetFilename = `${sessionId}_creative${blockIndex.padStart(2, '0')}_${attempt.padStart(2, '0')}.png`;
            const sourcePath = path.join(process.cwd(), 'generated_images', originalFilename);

            if (fs.existsSync(sourcePath)) {
                fs.copyFileSync(sourcePath, path.join(sessionDir, assetFilename));
            } else {
                console.error('Source image not found in generated_images:', sourcePath);
                // Fallback to fetch if source is not local (unlikely but safe)
                try {
                    const imgRes = await fetch(imageUrl);
                    if (imgRes.ok) {
                        const buffer = Buffer.from(await imgRes.arrayBuffer());
                        fs.writeFileSync(path.join(sessionDir, assetFilename), buffer);
                    }
                } catch (e) {
                    console.error('Failed to save asset image via fallback fetch:', e);
                }
            }

            // Update metadata.json with asset details (like original prompt)
            const metadataPath = path.join(sessionDir, 'metadata.json');
            if (fs.existsSync(metadataPath)) {
                try {
                    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                    if (!metadata.assets) metadata.assets = {};
                    metadata.assets[assetFilename] = { prompt, blockIndex, attempt };

                    // Clear from pendingTasks if taskId was provided
                    if (taskId && metadata.pendingTasks && metadata.pendingTasks[taskId]) {
                        delete metadata.pendingTasks[taskId];
                    }

                    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                } catch (e) {
                    console.error('Failed to update metadata.json with asset prompt:', e);
                }
            }

            return NextResponse.json({ success: true, assetUrl: `/history/${sessionId}/${assetFilename}` });
        }

        if (type === 'save_pending_task') {
            const sessionId = formData.get('sessionId') as string;
            const taskId = formData.get('taskId') as string;
            const prompt = formData.get('prompt') as string;
            const blockIndex = formData.get('blockIndex') as string;
            const attempt = formData.get('attempt') as string;

            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) {
                return NextResponse.json({ error: 'Session not found' }, { status: 404 });
            }

            const metadataPath = path.join(sessionDir, 'metadata.json');
            if (fs.existsSync(metadataPath)) {
                try {
                    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                    if (!metadata.pendingTasks) metadata.pendingTasks = {};
                    metadata.pendingTasks[taskId] = { prompt, blockIndex, attempt, timestamp: new Date().toISOString() };
                    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                } catch (e) {
                    console.error('Failed to save pending task:', e);
                }
            }
            return NextResponse.json({ success: true });
        }

        if (type === 'toggle_favorite') {
            const sessionId = formData.get('sessionId') as string;
            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

            const metadataPath = path.join(sessionDir, 'metadata.json');
            if (fs.existsSync(metadataPath)) {
                const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                metadata.favorited = !metadata.favorited;
                fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                return NextResponse.json({ success: true, favorited: metadata.favorited });
            }
            return NextResponse.json({ error: 'Metadata not found' }, { status: 404 });
        }

        if (type === 'toggle_like') {
            const sessionId = formData.get('sessionId') as string;
            const assetFilename = formData.get('assetFilename') as string;
            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

            const metadataPath = path.join(sessionDir, 'metadata.json');
            if (fs.existsSync(metadataPath)) {
                const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                if (!metadata.assets) metadata.assets = {};
                if (!metadata.assets[assetFilename]) metadata.assets[assetFilename] = {};
                metadata.assets[assetFilename].liked = !metadata.assets[assetFilename].liked;
                fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                return NextResponse.json({ success: true, liked: metadata.assets[assetFilename].liked });
            }
            return NextResponse.json({ error: 'Metadata not found' }, { status: 404 });
        }

        if (type === 'update_analysis') {
            const sessionId = formData.get('sessionId') as string;
            const analysisData = formData.get('analysisData') as string;
            const sessionDir = path.join(HISTORY_ROOT, sessionId);
            if (!fs.existsSync(sessionDir)) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

            const metadataPath = path.join(sessionDir, 'metadata.json');
            if (fs.existsSync(metadataPath)) {
                const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                metadata.analysisData = JSON.parse(analysisData);
                metadata.lastReanalysed = new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
                fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                return NextResponse.json({ success: true });
            }
            return NextResponse.json({ error: 'Metadata not found' }, { status: 404 });
        }

        if (type === 'clear_all_likes') {
            if (!fs.existsSync(HISTORY_ROOT)) return NextResponse.json({ success: true });
            const dirs = fs.readdirSync(HISTORY_ROOT);
            for (const dir of dirs) {
                const sessionDir = path.join(HISTORY_ROOT, dir);
                if (!fs.statSync(sessionDir).isDirectory()) continue;

                const metadataPath = path.join(sessionDir, 'metadata.json');
                if (fs.existsSync(metadataPath)) {
                    try {
                        const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
                        if (metadata.assets) {
                            let changed = false;
                            Object.keys(metadata.assets).forEach(filename => {
                                if (metadata.assets[filename].liked) {
                                    metadata.assets[filename].liked = false;
                                    changed = true;
                                }
                            });
                            if (changed) {
                                fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
                            }
                        }
                    } catch (e) {
                        console.error(`Failed to clear likes for session ${dir}:`, e);
                    }
                }
            }
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    } catch (error) {
        console.error('History POST error:', error);
        return NextResponse.json({ error: 'Failed to process history' }, { status: 500 });
    }
}
