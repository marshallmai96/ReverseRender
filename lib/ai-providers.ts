/**
 * AI Provider integrations — Gemini & OpenAI for analysis, Kie.AI for image generation
 */
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';

// ─── Analysis Providers ────────────────────────────────────────

export async function analyzeWithGemini(
    imageBase64: string,
    mimeType: string,
    prompt: string,
    model: string
): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

    const genAI = new GoogleGenerativeAI(apiKey);
    const genModel = genAI.getGenerativeModel({ model });

    const result = await genModel.generateContent([
        {
            inlineData: {
                data: imageBase64,
                mimeType,
            },
        },
        { text: prompt },
    ]);

    const response = result.response;
    return response.text();
}

export async function analyzeWithOpenAI(
    imageBase64: string,
    mimeType: string,
    prompt: string,
    model: string
): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is not set');

    const openai = new OpenAI({ apiKey });

    const response = await openai.chat.completions.create({
        model,
        messages: [
            {
                role: 'user',
                content: [
                    {
                        type: 'image_url',
                        image_url: {
                            url: `data:${mimeType};base64,${imageBase64}`,
                        },
                    },
                    { type: 'text', text: prompt },
                ],
            },
        ],
        max_completion_tokens: 4096,
    });

    return response.choices[0]?.message?.content || '';
}

// ─── Image Generation (Kie.AI) ──────────────────────────────────

export type ImageGenModel = 'nano-banana' | 'nano-banana-pro' | 'nano-banana-2';

const MODEL_MAP: Record<ImageGenModel, string> = {
    'nano-banana': 'google/nano-banana',
    'nano-banana-pro': 'nano-banana-pro',
    'nano-banana-2': 'nano-banana-2',
};

export async function createKieTask(
    prompt: string,
    model: ImageGenModel,
): Promise<{ taskId: string }> {
    const apiKey = process.env.KIE_AI_API_KEY;
    if (!apiKey) throw new Error('KIE_AI_API_KEY is not set');

    const modelId = MODEL_MAP[model] || model;
    console.log(`[Image Generation] Creating task for model=${modelId}`);

    const response = await fetch('https://api.kie.ai/api/v1/jobs/createTask', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: modelId,
            input: {
                prompt: prompt,
                aspect_ratio: 'auto',
                resolution: '1K',
                output_format: 'png',
            },
        }),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Kie.AI Create Task error: ${response.status} ${errorData.message || errorData.msg || response.statusText}`);
    }

    const result = await response.json();
    const taskId = result.data?.taskId || result.taskId || result.data?.task_id || result.task_id;

    if (!taskId) {
        throw new Error('Kie.AI did not return a taskId. Response: ' + JSON.stringify(result));
    }

    console.log(`[Image Generation] Task created: ${taskId}`);
    return { taskId };
}

export type KiePollResult = {
    status: 'pending' | 'success' | 'failed';
    imageUrl?: string;
    error?: string;
};

export async function pollKieTask(taskId: string): Promise<KiePollResult> {
    const apiKey = process.env.KIE_AI_API_KEY;
    if (!apiKey) throw new Error('KIE_AI_API_KEY is not set');

    const pollUrl = `https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`;
    console.log(`[Image Generation] Polling: ${pollUrl}`);
    const pollRes = await fetch(
        pollUrl,
        { headers: { 'Authorization': `Bearer ${apiKey}` } }
    );

    if (!pollRes.ok) {
        console.log(`[Image Generation] Polling HTTP error: ${pollRes.status}`);
        return { status: 'pending' };
    }

    const pollData = await pollRes.json();
    // Log a bit more for debugging if needed
    console.log(`[Image Generation] Poll response state: ${pollData.data?.state}`);

    const data = pollData.data;
    if (!data) {
        return { status: 'pending' };
    }

    const state = (data.state || data.status || '').toString().toLowerCase();

    // Check for success states
    if (state === 'success' || state === 'succeeded' || state === 'completed' || state === 'done') {
        let imageUrl = '';

        // Try resultJson first - Kie.AI often embeds a stringified JSON here
        const resultJson = data.resultJson;
        if (resultJson) {
            try {
                const parsed = typeof resultJson === 'string' ? JSON.parse(resultJson) : resultJson;
                if (Array.isArray(parsed) && parsed.length > 0) {
                    imageUrl = parsed[0];
                } else if (typeof parsed === 'string') {
                    imageUrl = parsed;
                } else if (parsed.resultUrls && Array.isArray(parsed.resultUrls) && parsed.resultUrls.length > 0) {
                    imageUrl = parsed.resultUrls[0];
                } else if (parsed.url) {
                    imageUrl = parsed.url;
                } else if (parsed.image_url) {
                    imageUrl = parsed.image_url;
                }
            } catch {
                imageUrl = resultJson;
            }
        }

        // Fallback: check other common fields
        if (!imageUrl && data.output) {
            if (Array.isArray(data.output) && data.output.length > 0) imageUrl = data.output[0];
            else if (typeof data.output === 'string') imageUrl = data.output;
        }
        if (!imageUrl && data.image_url) imageUrl = data.image_url;
        if (!imageUrl && data.urls && data.urls.length > 0) imageUrl = data.urls[0];

        return imageUrl ? { status: 'success', imageUrl } : { status: 'pending' };
    } else if (state === 'fail' || state === 'failed' || state === 'error') {
        return { status: 'failed', error: data.error || data.message || data.failMsg || 'Unknown error' };
    }

    return { status: 'pending' };
}



export async function downloadImageAsBase64(imageUrl: string): Promise<{ imageBase64: string; mimeType: string }> {
    const imageRes = await fetch(imageUrl);
    if (!imageRes.ok) throw new Error(`Failed to fetch generated image from ${imageUrl}`);
    const buffer = Buffer.from(await imageRes.arrayBuffer());
    const contentType = imageRes.headers.get('content-type') || 'image/png';
    return { imageBase64: buffer.toString('base64'), mimeType: contentType };
}

// ─── Provider Router ────────────────────────────────────────────

export function isGeminiModel(model: string): boolean {
    return model.startsWith('gemini');
}

export function isOpenAIModel(model: string): boolean {
    return model.startsWith('gpt') || model.startsWith('o1') || model.startsWith('openai');
}

export async function analyzeImage(
    imageBase64: string,
    mimeType: string,
    prompt: string,
    model: string
): Promise<string> {
    if (isGeminiModel(model)) {
        return analyzeWithGemini(imageBase64, mimeType, prompt, model);
    } else if (isOpenAIModel(model)) {
        return analyzeWithOpenAI(imageBase64, mimeType, prompt, model);
    } else {
        throw new Error(`Unsupported analysis model: ${model}`);
    }
}
