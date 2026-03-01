'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import ImageUpload from '@/components/ImageUpload';
import ModelSelector from '@/components/ModelSelector';
import PromptBlock from '@/components/PromptBlock';
import LoadingOverlay from '@/components/LoadingOverlay';
import GeneratedImageDisplay from '@/components/GeneratedImageDisplay';

// ─── Types ───────────────────────────────────────────────────

interface AnalysisData {
  deconstructive_report: string;
  reconstructive_prompt: string;
  creative_prompt_1: string;
  creative_prompt_2: string;
  creative_prompt_3: string;
  creative_prompt_4: string;
}

interface GeneratedImage {
  id: string;
  url: string;
  filename?: string;
  prompt?: string;
  blockIndex: number;
  blockTitle: string;
  timestamp: string;
  isPending?: boolean;
  liked?: boolean;
}

interface HistoryItem {
  id: string;
  timestamp: string;
  sourceImagePreview?: string;
  analysisModel: string;
  analysisData: AnalysisData;
  generatedImageUrl?: string;
  generatedFilename?: string;
  imageGenModel: string;
  assets?: Record<string, any>;
  favorited?: boolean;
}

const BLOCK_TITLES = [
  'Deconstructive Report',
  'Re-constructive Prompt',
  'Creative Prompt 1',
  'Creative Prompt 2',
  'Creative Prompt 3',
  'Creative Prompt 4',
];

interface PollingState {
  taskId: string | null;
  elapsed: number;
  attempts: number;
  status: string;
}

const BLOCK_KEYS: (keyof AnalysisData)[] = [
  'deconstructive_report',
  'reconstructive_prompt',
  'creative_prompt_1',
  'creative_prompt_2',
  'creative_prompt_3',
  'creative_prompt_4',
];

const ANALYSIS_MODELS = [
  { value: 'gpt-4o', label: 'GPT-4o', group: 'OpenAI' },
  { value: 'gpt-5.2', label: 'GPT-5.2', group: 'OpenAI' },
];

const IMAGE_GEN_MODELS = [
  { value: 'nano-banana', label: 'Nano Banana', group: 'Kie.AI' },
  { value: 'nano-banana-pro', label: 'Nano Banana Pro', group: 'Kie.AI' },
  { value: 'nano-banana-2', label: 'Nano Banana Pro 2', group: 'Kie.AI' },
];

const PROMPT_SETS = [
  { value: 'ideate_character', label: 'Ideate Characters', group: 'Prompt Funnels' },
  { value: 'create_scene', label: 'Create Scenes', group: 'Prompt Funnels' },
];


// ─── Utilities ───────────────────────────────────────────────

const generateUUID = () => {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11) + '-' + Date.now().toString(36);
};

// ─── Main Page ───────────────────────────────────────────────

export default function Home() {
  // Analysis state
  const [uploadedImage, setUploadedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analysisModel, setAnalysisModel] = useState('gpt-5.2');
  const [promptSet, setPromptSet] = useState('ideate_character');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [rawResponse, setRawResponse] = useState<string | null>(null);

  // Generation state
  const [blockDeconstructive, setBlockDeconstructive] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true, 4: true, 5: true });
  const [blockReference, setBlockReference] = useState<Record<number, boolean>>({});
  const [globalDeconstructive, setGlobalDeconstructive] = useState(true);
  const [globalReference, setGlobalReference] = useState(false);
  const [referenceImage, setReferenceImage] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [imageGenModel, setImageGenModel] = useState('nano-banana');
  const [generatingIndices, setGeneratingIndices] = useState<Set<number>>(new Set());
  const [pollingStates, setPollingStates] = useState<Record<number, PollingState>>({});
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [autoGenerateAll, setAutoGenerateAll] = useState(true);
  const [autoGenerateReconstruct, setAutoGenerateReconstruct] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [blockAttempts, setBlockAttempts] = useState<Record<number, number>>({});
  const [expandedPrompts, setExpandedPrompts] = useState<Set<string>>(new Set());
  const [isHistorySession, setIsHistorySession] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'saved' | 'liked_assets'>('all');
  const [favoritedSessions, setFavoritedSessions] = useState<Set<string>>(new Set());

  // Gallery UI state
  const [likedImages, setLikedImages] = useState<Set<string>>(new Set());
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'liked'>('all');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showRawDebug, setShowRawDebug] = useState(false);


  // Polling timers (indexed by block index)
  const pollingRefs = useRef<Record<number, NodeJS.Timeout | null>>({});
  const elapsedRefs = useRef<Record<number, NodeJS.Timeout | null>>({});

  // Editable blocks
  const [editedBlocks, setEditedBlocks] = useState<Record<number, string>>({});

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Load history from API
  useEffect(() => {
    fetchHistory();

    // Check for sourceImage query parameter
    const params = new URLSearchParams(window.location.search);
    const sourceImageUrl = params.get('sourceImage');

    if (sourceImageUrl) {
      const loadExternalImage = async () => {
        try {
          setIsAnalyzing(true);
          const response = await fetch(sourceImageUrl);
          const blob = await response.blob();
          const filename = sourceImageUrl.split('/').pop() || 'imported-image.png';
          const file = new File([blob], filename, { type: blob.type });

          setUploadedImage(file);
          setImagePreview(URL.createObjectURL(file));
          showToast('Image imported successfully!');

          // Clean up URL parameter without refreshing
          const newUrl = window.location.pathname;
          window.history.replaceState({}, '', newUrl);
        } catch (err) {
          console.error('Failed to load shared image:', err);
          showToast('Failed to load shared image');
        } finally {
          setIsAnalyzing(false);
        }
      };
      loadExternalImage();
    }
  }, []);


  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/history');
      const data = await res.json();
      if (data.history) {
        setHistory(data.history);
        // Sync favoritedSessions Set from history data
        const favorites = new Set<string>(
          data.history.filter((s: any) => s.favorited).map((s: any) => s.id)
        );
        setFavoritedSessions(favorites);
      }
    } catch (err) {
      console.error('Failed to fetch history:', err);
    }
  };

  const saveToHistory = async (item: HistoryItem) => {
    // Legacy save - actual history is now handled by API
    setHistory((prev) => [item, ...prev].slice(0, 50));
  };

  const loadFromHistory = async (historyItem: HistoryItem) => {
    try {
      showToast(`Loading session ${historyItem.id}...`);
      const res = await fetch(`/api/history?sessionId=${historyItem.id}`);
      const data = await res.json();

      if (data.metadata) {
        setAnalysisData(data.metadata.analysisData);
        setAnalysisModel(data.metadata.analysisModel);
        setImageGenModel(data.metadata.imageGenModel);
        setImagePreview(data.metadata.sourceImagePreview || null);
        setCurrentSessionId(data.metadata.id);
        setIsHistorySession(true);

        // Restore favorites
        if (data.metadata.favorited) {
          setFavoritedSessions(prev => new Set(prev).add(historyItem.id));
        }
      }

      if (data.assets) {
        // Map assets to GeneratedImage format
        const mappedAssets: GeneratedImage[] = data.assets.map((a: any) => {
          if (a.filename.includes('_original')) {
            return {
              id: a.id,
              url: a.url,
              filename: a.filename,
              blockIndex: -1,
              blockTitle: 'Source Image',
              timestamp: 'Original',
            };
          }

          // Pattern: YYMMDD_HHMMSS_creativeXXYY.png
          const match = a.filename.match(/creative(\d{2})/);
          const blockIdx = match ? parseInt(match[1]) - 1 : 1;

          return {
            id: a.id,
            url: a.url,
            filename: a.filename,
            prompt: a.prompt,
            blockIndex: blockIdx,
            blockTitle: BLOCK_TITLES[blockIdx] || 'Variation',
            timestamp: 'Session Asset',
            liked: a.liked || false,
          };
        }).sort((a: any, b: any) => b.filename.localeCompare(a.filename));
        setGeneratedImages(mappedAssets);

        // Restore blockAttempts to prevent overwriting existing files
        const restoredAttempts: Record<number, number> = {};
        data.assets.forEach((a: any) => {
          const match = a.filename.match(/creative(\d{2})_(\d{2})/);
          if (match) {
            const bIdx = parseInt(match[1]) - 1;
            const att = parseInt(match[2]);
            if (!restoredAttempts[bIdx] || att > restoredAttempts[bIdx]) {
              restoredAttempts[bIdx] = att;
            }
          }
        });
        setBlockAttempts(restoredAttempts);

        // Restore liked state
        const likedIds = new Set<string>(
          mappedAssets.filter((a: any) => a.liked).map((a: any) => a.id)
        );
        setLikedImages(likedIds);
      } else {
        setGeneratedImages([]);
      }

      setEditedBlocks({});
      setIsHistoryOpen(false);

      // Handle pending tasks recovery
      if (data.metadata?.pendingTasks) {
        Object.entries(data.metadata.pendingTasks).forEach(([tid, taskInfo]: [string, any]) => {
          const bIdx = parseInt(taskInfo.blockIndex);
          handleGenerate(bIdx, data.metadata.analysisData, historyItem.id, undefined, tid, taskInfo.prompt);
        });
      }

      showToast('Session loaded successfully');
    } catch (err) {
      console.error('Failed to load history session:', err);
      showToast('Failed to load session');
    }
  };

  const handleReanalyse = async () => {
    if (!currentSessionId || !imagePreview) return;
    setIsAnalyzing(true);
    showToast('Re-analysing session...');
    try {
      // Fetch source image as blob
      const imgRes = await fetch(imagePreview);
      const blob = await imgRes.blob();
      const file = new File([blob], 'source.jpg', { type: blob.type });

      const formData = new FormData();
      formData.append('image', file);
      formData.append('model', analysisModel);
      formData.append('promptSet', promptSet);

      const res = await fetch('/api/analyze', { method: 'POST', body: formData });
      const result = await res.json();

      if (result.success && result.data) {
        setAnalysisData(result.data);

        // Save updated analysis to session
        const updateData = new FormData();
        updateData.append('type', 'update_analysis');
        updateData.append('sessionId', currentSessionId);
        updateData.append('analysisData', JSON.stringify(result.data));
        await fetch('/api/history', { method: 'POST', body: updateData });
        showToast('Session re-analysed and updated!');

        // ─── Auto Generation ────────────────────────────
        if (autoGenerateAll) {
          showToast('Triggering auto-generation for all creative prompts...');
          const blocksToTrigger = [1, 2, 3, 4, 5];
          const placeholders = blocksToTrigger.map(idx => ({
            id: `pending-${idx}-${generateUUID()}`,
            url: '',
            blockIndex: idx,
            blockTitle: BLOCK_TITLES[idx],
            timestamp: 'Pending...',
            isPending: true,
          }));
          setGeneratedImages(prev => [...placeholders.slice().reverse(), ...prev]);
          placeholders.forEach((placeholder, i) => {
            setTimeout(() => {
              handleGenerate(placeholder.blockIndex, result.data, currentSessionId, placeholder.id);
            }, i * 50);
          });
        } else if (autoGenerateReconstruct) {
          showToast('Triggering auto-generation for Re-constructive Prompt...');
          handleGenerate(1, result.data, currentSessionId);
        }
      } else {
        setAnalysisError(result.error || 'Re-analysis failed');
        if (result.rawResponse) {
          setRawResponse(result.rawResponse);
          setShowRawDebug(true);
        }
        showToast('Re-analysis failed: ' + (result.error || 'Unknown error'));
      }
    } catch (e) {
      console.error('Re-analyse error:', e);
      showToast('Re-analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleToggleFavorite = async (sessionId: string) => {
    const fd = new FormData();
    fd.append('type', 'toggle_favorite');
    fd.append('sessionId', sessionId);
    const res = await fetch('/api/history', { method: 'POST', body: fd });
    const data = await res.json();

    const isNowFavorited = data.favorited;

    setFavoritedSessions(prev => {
      const next = new Set(prev);
      isNowFavorited ? next.add(sessionId) : next.delete(sessionId);
      return next;
    });

    // Update history state for instant sidebar sync
    setHistory(prev => prev.map(item => {
      if (item.id === sessionId) {
        return { ...item, favorited: isNowFavorited };
      }
      return item;
    }));
  };

  const handleClearAllLikes = async () => {
    if (!confirm('Clear all liked images across all sessions?')) return;
    try {
      const fd = new FormData();
      fd.append('type', 'clear_all_likes');
      await fetch('/api/history', { method: 'POST', body: fd });

      // Optimistic local update
      setLikedImages(new Set());
      setHistory(prev => prev.map(item => {
        if (!item.assets) return item;
        const nextAssets = { ...item.assets };
        Object.keys(nextAssets).forEach(k => {
          nextAssets[k] = { ...nextAssets[k], liked: false };
        });
        return { ...item, assets: nextAssets };
      }));
      showToast('All liked images cleared');
    } catch (e) {
      console.error('Failed to clear likes:', e);
      showToast('Failed to clear likes');
    }
  };

  const handleToggleLike = async (img: GeneratedImage) => {
    const isLiked = likedImages.has(img.id);
    setLikedImages(prev => {
      const next = new Set(prev);
      isLiked ? next.delete(img.id) : next.add(img.id);
      return next;
    });
    // Persist to history if we have a session and filename
    if (currentSessionId && img.filename) {
      const fd = new FormData();
      fd.append('type', 'toggle_like');
      fd.append('sessionId', currentSessionId);
      fd.append('assetFilename', img.filename);
      await fetch('/api/history', { method: 'POST', body: fd });

      // Update local history state for global consistency
      setHistory(prev => prev.map(item => {
        if (item.id === currentSessionId) {
          const nextAssets = { ...(item.assets || {}) };
          if (!nextAssets[img.filename!]) nextAssets[img.filename!] = {} as any;
          nextAssets[img.filename!].liked = !isLiked;
          return { ...item, assets: nextAssets };
        }
        return item;
      }));
    }
  };


  // ─── Analyze ────────────────────────────────────────────

  const handleAnalyze = async () => {
    if (!uploadedImage) {
      showToast('Please upload an image first');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisData(null);
    setAnalysisError(null);
    setRawResponse(null);
    setGeneratedImages([]);
    setBlockAttempts({});
    setCurrentSessionId(null);
    setIsHistorySession(false);
    setEditedBlocks({});
    setGenerationError(null);

    try {
      const formData = new FormData();
      formData.append('image', uploadedImage);
      formData.append('model', analysisModel);
      formData.append('promptSet', promptSet);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (result.success && result.data) {
        setAnalysisData(result.data);
        showToast('Analysis complete! 6 blocks generated.');

        // Initialize history session via API
        let newSessionId = '';
        try {
          const histFormData = new FormData();
          histFormData.append('type', 'init');
          histFormData.append('analysisModel', analysisModel);
          histFormData.append('analysisData', JSON.stringify(result.data));
          histFormData.append('imageGenModel', imageGenModel);
          if (uploadedImage) histFormData.append('image', uploadedImage);

          const histRes = await fetch('/api/history', { method: 'POST', body: histFormData });
          const histResult = await histRes.json();
          if (histResult.success) {
            newSessionId = histResult.id;
            setCurrentSessionId(newSessionId);
            fetchHistory(); // Refresh sidebar
          }
        } catch (e) {
          console.error('History init error:', e);
        }

        // ─── Auto Generation ────────────────────────────
        if (autoGenerateAll) {
          showToast('Triggering auto-generation for all creative prompts...');

          // Trigger indices 1 to 5
          const blocksToTrigger = [1, 2, 3, 4, 5];

          // 1. Bulk creation of placeholders for instant UI feedback
          const placeholders = blocksToTrigger.map(idx => ({
            id: `pending-${idx}-${generateUUID()}`,
            url: '',
            blockIndex: idx,
            blockTitle: BLOCK_TITLES[idx],
            timestamp: 'Pending...',
            isPending: true,
          }));

          setGeneratedImages(prev => [...placeholders.slice().reverse(), ...prev]);

          // 2. Launch concurrent generation tasks
          placeholders.forEach((placeholder, i) => {
            setTimeout(() => {
              handleGenerate(placeholder.blockIndex, result.data, newSessionId, placeholder.id);
            }, i * 50);
          });
        } else if (autoGenerateReconstruct) {
          showToast('Triggering auto-generation for Re-constructive Prompt...');
          handleGenerate(1, result.data, newSessionId);
        }
      } else {
        setAnalysisError(result.error || 'Analysis failed');
        if (result.rawResponse) {
          setRawResponse(result.rawResponse);
          setShowRawDebug(true);
        }
      }
    } catch (err) {
      setAnalysisError(`Network error: ${(err as Error).message}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ─── Generate Image ─────────────────────────────────────

  const stopPolling = useCallback((index: number) => {
    if (pollingRefs.current[index]) {
      clearInterval(pollingRefs.current[index]!);
      pollingRefs.current[index] = null;
    }
    if (elapsedRefs.current[index]) {
      clearInterval(elapsedRefs.current[index]!);
      elapsedRefs.current[index] = null;
    }

    setGeneratingIndices((prev) => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });

    setPollingStates((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  }, []);

  const handleGenerate = async (blockIndex: number, overrideData?: AnalysisData, sessionIdOverride?: string, preExistingPlaceholderId?: string, resumeTaskId?: string, resumeFullPrompt?: string) => {
    const activeData = overrideData || analysisData;
    if (!activeData && !resumeTaskId) return;

    const key = BLOCK_KEYS[blockIndex];
    const promptContent = resumeFullPrompt || editedBlocks[blockIndex] || (activeData ? activeData[key] : '');

    // Track attempt number
    const currentAttempt = (blockAttempts[blockIndex] || 0) + 1;
    setBlockAttempts(prev => ({ ...prev, [blockIndex]: currentAttempt }));

    stopPolling(blockIndex);

    setGeneratingIndices(prev => new Set(prev).add(blockIndex));
    setPollingStates(prev => ({
      ...prev,
      [blockIndex]: {
        taskId: null,
        elapsed: 0,
        attempts: 0,
        status: 'Submitting task to Kie.AI...'
      }
    }));

    // Insert placeholder immediately if not provided (manual click case)
    const placeholderId = preExistingPlaceholderId || `pending-${blockIndex}-${generateUUID()}`;
    if (!preExistingPlaceholderId) {
      const placeholderImage: GeneratedImage = {
        id: placeholderId,
        url: '',
        prompt: promptContent,
        blockIndex: blockIndex,
        blockTitle: BLOCK_TITLES[blockIndex],
        timestamp: 'Pending...',
        isPending: true,
      };
      setGeneratedImages(prev => [placeholderImage, ...prev]);
    }

    let taskId = resumeTaskId || '';
    let actualFullPrompt = resumeFullPrompt || '';

    try {
      if (!resumeTaskId) {
        // Step 1: Create the task
        const formData = new FormData();
        formData.append('prompt', promptContent);
        formData.append('model', imageGenModel);
        formData.append('promptId', key);

        const needsDeconstructive = globalDeconstructive && blockDeconstructive[blockIndex];
        const needsReference = globalReference && blockReference[blockIndex];

        if (needsDeconstructive && activeData && activeData.deconstructive_report) {
          formData.append('deconstructiveReport', editedBlocks[0] ?? activeData.deconstructive_report);
        }

        if (needsReference && uploadedImage) {
          formData.append('referenceImage', uploadedImage);
        }

        const response = await fetch('/api/generate', {
          method: 'POST',
          body: formData,
        });

        const result = await response.json();

        if (!result.success || !result.taskId) {
          setGenerationError(result.error || 'Failed to create generation task');
          stopPolling(blockIndex);
          return;
        }

        taskId = result.taskId;
        const promptId = result.promptId || key;
        actualFullPrompt = result.fullPrompt || promptContent;

        setPollingStates(prev => ({
          ...prev,
          [blockIndex]: {
            ...prev[blockIndex],
            taskId,
            status: 'Task created. Waiting for Kie.AI...'
          }
        }));

        // Persist pending task to history immediately
        if (sessionIdOverride || currentSessionId) {
          const pendingData = new FormData();
          pendingData.append('type', 'save_pending_task');
          pendingData.append('sessionId', sessionIdOverride ?? currentSessionId ?? '');
          pendingData.append('taskId', taskId);
          pendingData.append('prompt', actualFullPrompt);
          pendingData.append('blockIndex', blockIndex.toString());
          pendingData.append('attempt', currentAttempt.toString());
          fetch('/api/history', { method: 'POST', body: pendingData }).catch(e => console.error('Failed to persist pending task:', e));
        }
      } else {
        // Resume case: init polling state
        setPollingStates(prev => ({
          ...prev,
          [blockIndex]: {
            ...prev[blockIndex],
            taskId: resumeTaskId,
            status: 'Resuming task...'
          }
        }));
      }

      const promptId = key; // Use the block key as stable promptId for polling

      // Step 2: Start elapsed timer (1s tick)
      elapsedRefs.current[blockIndex] = setInterval(() => {
        setPollingStates(prev => {
          if (!prev[blockIndex]) return prev;
          return {
            ...prev,
            [blockIndex]: {
              ...prev[blockIndex],
              elapsed: (prev[blockIndex]?.elapsed || 0) + 1
            }
          };
        });
      }, 1000);

      // Step 3: Start polling
      const doPoll = async () => {
        try {
          setPollingStates(prev => {
            if (!prev[blockIndex]) return prev;
            return {
              ...prev,
              [blockIndex]: {
                ...prev[blockIndex],
                attempts: (prev[blockIndex]?.attempts || 0) + 1,
                status: 'Checking status...'
              }
            };
          });

          const pollRes = await fetch(
            `/api/generate/poll?taskId=${encodeURIComponent(taskId)}&model=${encodeURIComponent(imageGenModel)}&promptId=${encodeURIComponent(promptId)}&attempt=${currentAttempt}`
          );
          const pollData = await pollRes.json();

          if (pollData.status === 'success') {
            const newImage: GeneratedImage = {
              id: generateUUID(),
              url: pollData.imageUrl,
              filename: pollData.filename,
              prompt: actualFullPrompt,
              blockIndex: blockIndex,
              blockTitle: BLOCK_TITLES[blockIndex],
              timestamp: new Date().toLocaleTimeString(),
            };

            // Replace placeholder with final image
            setGeneratedImages(prev => prev.map(img =>
              img.id === placeholderId
                ? { ...newImage, isPending: false }
                : img
            ));

            // Save to history filesystem
            if (sessionIdOverride || currentSessionId) {
              try {
                const assetData = new FormData();
                assetData.append('type', 'save_asset');
                assetData.append('sessionId', sessionIdOverride ?? currentSessionId ?? '');
                assetData.append('blockIndex', (blockIndex + 1).toString());
                assetData.append('attempt', currentAttempt.toString());
                assetData.append('imageUrl', pollData.imageUrl);
                assetData.append('filename', pollData.filename || ''); // Pass filename for local copy
                assetData.append('prompt', actualFullPrompt);
                assetData.append('taskId', taskId);

                await fetch('/api/history', { method: 'POST', body: assetData });
              } catch (e) {
                console.error('Failed to save asset to history:', e);
              }
            }

            showToast(`${BLOCK_TITLES[blockIndex]} generated successfully!`);
            stopPolling(blockIndex);
          } else if (pollData.status === 'failed') {
            setGenerationError(pollData.error || 'Generation failed');
            // Remove placeholder on failure
            setGeneratedImages(prev => prev.filter(img => img.id !== placeholderId));
            stopPolling(blockIndex);
          } else {
            setPollingStates(prev => {
              if (!prev[blockIndex]) return prev;
              return {
                ...prev,
                [blockIndex]: {
                  ...prev[blockIndex],
                  status: 'Still generating... will check again in 15s'
                }
              };
            });
          }
        } catch (err) {
          console.error(`Poll error for block ${blockIndex}:`, err);
        }
      };

      // Initial poll after 5s, then every 15s
      setTimeout(doPoll, 5000);
      pollingRefs.current[blockIndex] = setInterval(doPoll, 15000);

    } catch (err) {
      setGenerationError(`Network error: ${(err as Error).message}`);
      stopPolling(blockIndex);
    }
  };

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      Object.values(pollingRefs.current).forEach(t => t && clearInterval(t));
      Object.values(elapsedRefs.current).forEach(t => t && clearInterval(t));
    };
  }, []);

  // Global ESC key handler for lightbox
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightboxImage(null); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // ─── Block content getter ──────────────────────────────

  const getBlockContent = (index: number): string => {
    if (!analysisData) return '';
    return editedBlocks[index] ?? analysisData[BLOCK_KEYS[index]];
  };

  const updateBlockContent = (index: number, content: string) => {
    setEditedBlocks((prev) => ({ ...prev, [index]: content }));
  };

  // ─── Render ────────────────────────────────────────────

  return (
    <div className="min-h-screen">
      {/* Loading overlay */}
      {isAnalyzing && <LoadingOverlay message="Analyzing your image with AI..." />}

      {/* Header */}
      <header className="border-b border-[#808080]/10 bg-[#1b1b1b]/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2 sm:gap-3 hover:opacity-80 transition-opacity cursor-pointer">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#ffa31a] flex items-center justify-center shadow-lg shadow-[#ffa31a]/25">
              <svg className="w-5 h-5 sm:w-[22px] sm:h-[22px]" viewBox="0 0 24 24" fill="none" stroke="#1b1b1b" strokeWidth="2.5">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
            </div>
            <div>
              <h1 className="text-sm sm:text-lg font-bold text-white tracking-tight">HANGHILLSTUDIO</h1>
              <p className="text-[10px] sm:text-xs text-[#808080]">Reverse Render Engine</p>
            </div>
          </a>
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-lg bg-[#292929] border border-[#808080]/20 hover:border-[#ffa31a]/50 text-[#808080] hover:text-[#ffa31a] text-[10px] sm:text-xs font-semibold transition-all"
            >
              <svg width="12" height="12" className="sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>History</span>
            </button>
            <div className="text-[10px] sm:text-xs text-[#808080] hidden md:block">Reverse Render Engine</div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* ─── SECTION 1: Analysis ────────────────────────── */}
        <section className="mb-12">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 rounded-lg bg-[#ffa31a]/10 border border-[#ffa31a]/20 flex items-center justify-center">
              <span className="text-[#ffa31a] text-sm font-bold">1</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Image Analysis</h2>
              <p className="text-xs text-[#808080]">Upload an image and analyze it with AI</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Upload area */}
            <div className="lg:col-span-2">
              <ImageUpload
                id="analysis-image"
                label="Source Image"
                onImageSelect={(file, preview) => {
                  setUploadedImage(file);
                  setImagePreview(preview);
                }}
                preview={imagePreview}
              />
            </div>

            {/* Controls */}
            <div className="space-y-5">
              <ModelSelector
                id="analysis-model"
                label="Analysis Model"
                value={analysisModel}
                onChange={setAnalysisModel}
                options={ANALYSIS_MODELS}
              />

              <ModelSelector
                id="prompt-set"
                label="Prompt Set"
                value={promptSet}
                onChange={setPromptSet}
                options={PROMPT_SETS}
              />


              <div className="space-y-3">
                <button
                  id="analyze-button"
                  onClick={handleAnalyze}
                  disabled={!uploadedImage || isAnalyzing || isHistorySession}
                  className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#1b1b1b]/30 border-t-[#1b1b1b] rounded-full animate-spin" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      {isHistorySession ? 'Session Locked (Clear to Analyze New)' : 'Analyze Image'}
                    </>
                  )}
                </button>

                {(isHistorySession || analysisData) && (
                  <button
                    onClick={handleReanalyse}
                    disabled={isAnalyzing}
                    className="w-full py-3 rounded-xl bg-[#ffa31a]/10 border border-[#ffa31a]/30 hover:border-[#ffa31a] text-[#ffa31a] text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-[#ffa31a]/10"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
                      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                    </svg>
                    Re-Analyse (Refresh Prompts)
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ─── NEW SECTION 2: Creative Setup ───────────────── */}
        <section className="mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 rounded-lg bg-[#ffa31a]/10 border border-[#ffa31a]/20 flex items-center justify-center">
              <span className="text-[#ffa31a] text-sm font-bold">2</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Creative Setup</h2>
              <p className="text-xs text-[#808080]">Configure generation model and reference assets</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card p-5 border-[#808080]/10">
              <ModelSelector
                id="gen-model"
                label="Image Generation Model"
                value={imageGenModel}
                onChange={setImageGenModel}
                options={IMAGE_GEN_MODELS}
              />
              <p className="mt-4 text-[10px] text-[#808080] leading-relaxed italic">
                Choose the base model for image generation. Nano Banana is optimized for high-speed creative renders.
              </p>
            </div>

            <div className="card p-5 border-[#808080]/10">
              <ImageUpload
                id="reference-image"
                label="Reference Image (Optional)"
                onImageSelect={(file, preview) => {
                  setReferenceImage(file);
                  setReferencePreview(preview);
                }}
                preview={referencePreview}
                compact
              />
            </div>

            <div className="card p-5 border-[#808080]/10">
              <label className="block text-sm font-medium text-[#ffa31a] mb-4">Generation Controls</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <label className="flex items-center gap-3 cursor-pointer group/opt">
                  <div className="relative">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={autoGenerateAll}
                      onChange={(e) => {
                        setAutoGenerateAll(e.target.checked);
                        if (e.target.checked) setAutoGenerateReconstruct(false);
                      }}
                    />
                    <div className="w-10 h-5 bg-[#1b1b1b] rounded-full border border-[#808080]/30 peer-checked:bg-[#ffa31a]/20 peer-checked:border-[#ffa31a]/50 transition-all shadow-inner"></div>
                    <div className="absolute left-1 top-1 w-3 h-3 bg-[#808080] rounded-full peer-checked:left-6 peer-checked:bg-[#ffa31a] transition-all"></div>
                  </div>
                  <span className="text-xs text-[#808080] group-hover/opt:text-[#ffa31a] transition-colors">Auto generate alls (Reconstruction + Creative)</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer group/opt">
                  <div className="relative">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={autoGenerateReconstruct}
                      onChange={(e) => {
                        setAutoGenerateReconstruct(e.target.checked);
                        if (e.target.checked) setAutoGenerateAll(false);
                      }}
                    />
                    <div className="w-10 h-5 bg-[#1b1b1b] rounded-full border border-[#808080]/30 peer-checked:bg-[#ffa31a]/20 peer-checked:border-[#ffa31a]/50 transition-all shadow-inner"></div>
                    <div className="absolute left-1 top-1 w-3 h-3 bg-[#808080] rounded-full peer-checked:left-6 peer-checked:bg-[#ffa31a] transition-all"></div>
                  </div>
                  <span className="text-xs text-[#808080] group-hover/opt:text-[#ffa31a] transition-colors">Auto generate Reconstruct Image</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer group/opt">
                  <div className="relative">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={globalDeconstructive}
                      onChange={(e) => setGlobalDeconstructive(e.target.checked)}
                    />
                    <div className="w-10 h-5 bg-[#1b1b1b] rounded-full border border-[#808080]/30 peer-checked:bg-[#ffa31a]/20 peer-checked:border-[#ffa31a]/50 transition-all shadow-inner"></div>
                    <div className="absolute left-1 top-1 w-3 h-3 bg-[#808080] rounded-full peer-checked:left-6 peer-checked:bg-[#ffa31a] transition-all"></div>
                  </div>
                  <span className="text-xs text-[#808080] group-hover/opt:text-[#ffa31a] transition-colors">Global use of Deconstructive Analysis</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer group/opt">
                  <div className="relative">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={globalReference}
                      onChange={(e) => setGlobalReference(e.target.checked)}
                    />
                    <div className="w-10 h-5 bg-[#1b1b1b] rounded-full border border-[#808080]/30 peer-checked:bg-[#ffa31a]/20 peer-checked:border-[#ffa31a]/50 transition-all shadow-inner"></div>
                    <div className="absolute left-1 top-1 w-3 h-3 bg-[#808080] rounded-full peer-checked:left-6 peer-checked:bg-[#ffa31a] transition-all"></div>
                  </div>
                  <span className="text-xs text-[#808080] group-hover/opt:text-[#ffa31a] transition-colors">Global use of Reference Image</span>
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Error Display ──────────────────────────────── */}
        {analysisError && (
          <section className="mb-8 animate-fade-in-up">
            <div className="card p-5 border-red-500/30">
              <h3 className="text-red-400 font-semibold text-sm mb-2 flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                Analysis Error
              </h3>
              <p className="text-sm text-[#ffffff] mb-3">{analysisError}</p>
              {rawResponse && (
                <div className="mt-4 pt-4 border-t border-red-500/10">
                  <button
                    onClick={() => setShowRawDebug(!showRawDebug)}
                    className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#808080] hover:text-[#ffa31a] transition-colors mb-3"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="16 18 22 12 16 6" />
                      <polyline points="8 6 2 12 8 18" />
                    </svg>
                    {showRawDebug ? 'Hide Debug Output' : 'Debug Raw Response'}
                  </button>

                  {showRawDebug && (
                    <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[9px] text-[#ffa31a] font-bold uppercase tracking-tighter">Raw AI Output</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(rawResponse);
                            showToast('Raw output copied!');
                          }}
                          className="text-[9px] text-[#808080] hover:text-white uppercase font-bold"
                        >
                          Copy Output
                        </button>
                      </div>
                      <pre className="text-[10px] text-[#808080] bg-black/40 rounded-lg p-4 overflow-auto max-h-[300px] whitespace-pre-wrap border border-[#808080]/10 font-mono leading-relaxed">
                        {rawResponse}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ─── SECTION 4: Generated Gallery ─────────────────── */}
        {(generatedImages.length > 0 || generatingIndices.size > 0) && (
          <section className="mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#ffa31a]/10 border border-[#ffa31a]/20 flex items-center justify-center">
                  <span className="text-[#ffa31a] text-sm font-bold">{generatedImages.length}</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Generated Gallery</h2>
                  <p className="text-xs text-[#808080]">
                    All images generated in this session (newest first)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {/* Gallery filter tabs */}
                <div className="flex items-center gap-1 bg-[#222]/60 rounded-lg p-1 border border-[#808080]/10">
                  {(['all', 'liked'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setGalleryFilter(f)}
                      className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest transition-all ${galleryFilter === f
                        ? 'bg-[#ffa31a] text-[#1b1b1b]'
                        : 'text-[#808080] hover:text-white'
                        }`}
                    >
                      {f === 'liked' ? '❤ Liked' : 'All'}
                    </button>
                  ))}
                </div>
                {generatedImages.length > 0 && (
                  <button
                    onClick={() => setGeneratedImages([])}
                    className="text-xs font-semibold text-rose-400/70 hover:text-rose-400 transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-rose-500/5 border border-transparent hover:border-rose-500/10"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                    Clear Gallery
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 stagger-children mb-12">
              {generatedImages.filter(img => galleryFilter === 'all' || likedImages.has(img.id)).map((img) => (
                <div key={img.id} className="relative group animate-fade-in-up">
                  <div className="absolute -top-2 -right-2 z-10 flex flex-col items-end gap-1">
                    <div className="bg-[#1b1b1b] border border-[#ffa31a]/20 rounded shadow-lg px-2 py-0.5 pointer-events-none">
                      <span className="text-[10px] font-bold text-[#ffa31a]">{img.timestamp}</span>
                    </div>
                    {/* Heart/Like button */}
                    {!img.isPending && (
                      <button
                        onClick={() => handleToggleLike(img)}
                        title={likedImages.has(img.id) ? 'Unlike' : 'Like'}
                        className={`w-7 h-7 flex items-center justify-center rounded-full border shadow-lg transition-all hover:scale-110 active:scale-95 ${likedImages.has(img.id)
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-400'
                          : 'bg-[#1b1b1b]/90 border-[#808080]/30 text-[#808080] hover:text-rose-400 hover:border-rose-500/30'
                          }`}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill={likedImages.has(img.id) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                        </svg>
                      </button>
                    )}
                    {img.prompt && (
                      <button
                        onClick={() => setExpandedPrompts(prev => {
                          const next = new Set(prev);
                          if (next.has(img.id)) next.delete(img.id);
                          else next.add(img.id);
                          return next;
                        })}
                        className="bg-[#1b1b1b]/90 hover:bg-[#ffa31a]/10 border border-[#ffa31a]/30 rounded shadow-lg px-2 py-0.5 text-[9px] font-bold text-[#ffa31a] uppercase tracking-tighter transition-all hover:scale-105 active:scale-95"
                      >
                        {expandedPrompts.has(img.id) ? 'Collapse' : 'Expand Prompt'}
                      </button>
                    )}
                    {!img.isPending && (
                      <button
                        onClick={() => {
                          const url = new URL(window.location.href);
                          url.searchParams.set('sourceImage', img.url);
                          window.open(url.toString(), '_blank');
                        }}
                        className="bg-[#1b1b1b]/90 hover:bg-[#ffa31a]/10 border border-[#ffa31a]/30 rounded shadow-lg px-2 py-0.5 text-[9px] font-bold text-[#ffa31a] uppercase tracking-tighter transition-all hover:scale-105 active:scale-95 flex items-center gap-1"
                        title="Open in new session"
                      >
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                        Use in new session
                      </button>
                    )}
                  </div>
                  <div className="absolute -top-2 -left-2 z-10 bg-[#1b1b1b] border border-[#808080]/30 rounded shadow-lg px-2 py-0.5 pointer-events-none">
                    <span className="text-[10px] font-bold text-[#808080]">{img.blockTitle}</span>
                  </div>

                  {img.isPending ? (
                    <div className="card p-5 bg-[#1b1b1b] border-[#ffa31a]/10 h-[300px] flex flex-col items-center justify-center gap-4">
                      <div className="w-12 h-12 border-4 border-[#ffa31a]/10 border-t-[#ffa31a] rounded-full animate-spin" />
                      <div className="text-center">
                        <p className="text-[#ffa31a] text-sm font-bold animate-pulse">Rendering...</p>
                        <p className="text-[10px] text-[#808080] mt-1 italic">
                          {img.blockIndex === 1 ? 'Re-reconstructing from source' : `Generating ${BLOCK_TITLES[img.blockIndex]}`}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="cursor-zoom-in"
                      onClick={() => setLightboxImage(img.url)}
                      title="Click to enlarge"
                    >
                      <GeneratedImageDisplay
                        imageUrl={img.url}
                        filename={img.filename}
                      />
                    </div>
                  )}

                  {img.prompt && expandedPrompts.has(img.id) && (
                    <div className="mt-4 p-4 bg-black/80 rounded-lg border border-[#ffa31a]/20 animate-fade-in shadow-2xl shadow-black relative z-20">
                      <div className="flex items-center justify-between mb-2 pb-2 border-b border-[#ffa31a]/10">
                        <span className="text-[10px] text-[#ffa31a] font-bold uppercase tracking-widest">Generation Prompt</span>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] text-[#808080] font-mono">tokens: ~{Math.floor(img.prompt.length / 4)}</span>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(img.prompt || '');
                              showToast('Prompt copied!');
                            }}
                            className="text-[9px] font-bold text-[#ffa31a] uppercase tracking-widest px-2 py-0.5 rounded border border-[#ffa31a]/30 hover:bg-[#ffa31a]/10 transition-all"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#e0e0e0] font-mono whitespace-pre-wrap leading-relaxed selection:bg-[#ffa31a]/30">
                        {img.prompt}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Polling visual indicators for active generations */}
            {Object.entries(pollingStates).map(([idx, state]) => {
              const bIdx = parseInt(idx);
              return (
                <div key={idx} className="mb-8 card p-6 border-[#ffa31a]/30 bg-[#ffa31a]/5 animate-pulse">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 border-2 border-[#ffa31a]/30 border-t-[#ffa31a] rounded-full animate-spin" />
                      <span className="text-sm font-bold text-[#ffa31a]">
                        {BLOCK_TITLES[bIdx]}: {state.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono text-[#808080]">
                      <span>Attempt: {state.attempts}</span>
                      <span className="text-[#ffa31a]/80">
                        Elapsed: {Math.floor(state.elapsed / 60)}:{String(state.elapsed % 60).padStart(2, '0')}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-[#1b1b1b] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#cc7a00] to-[#ffa31a] transition-all duration-1000"
                      style={{ width: `${Math.min((state.elapsed / 180) * 100, 95)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* ─── SECTION 3: Prompt Blocks ───────────────────── */}
        {analysisData && (
          <section className="mb-12">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 rounded-lg bg-[#ffa31a]/10 border border-[#ffa31a]/20 flex items-center justify-center">
                <span className="text-[#ffa31a] text-sm font-bold">3</span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Prompt Blocks</h2>
                <p className="text-xs text-[#808080]">
                  Edit prompts and generate images from any block
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 stagger-children">
              {BLOCK_TITLES.map((title, index) => (
                <PromptBlock
                  key={BLOCK_KEYS[index]}
                  index={index}
                  title={title}
                  content={getBlockContent(index)}
                  onContentChange={(content) => updateBlockContent(index, content)}
                  onGenerate={() => handleGenerate(index)}
                  isGenerating={generatingIndices.has(index)}
                  showGenerateButton={index !== 0}
                  showDeconstructiveCheckbox={index >= 1}
                  useDeconstructive={blockDeconstructive[index] || (index >= 1 && globalDeconstructive)}
                  onToggleDeconstructive={() => setBlockDeconstructive(prev => ({ ...prev, [index]: !prev[index] }))}
                  showReferenceCheckbox={index >= 1}
                  useReferenceImage={blockReference[index] || (index >= 1 && globalReference)}
                  onToggleReferenceImage={() => setBlockReference(prev => ({ ...prev, [index]: !prev[index] }))}
                />
              ))}
            </div>
          </section>
        )}

        {generationError && (
          <section className="mb-8 animate-fade-in-up">
            <GeneratedImageDisplay imageUrl={null} error={generationError} />
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#808080]/10 py-6 text-center">
        <p className="text-xs text-[#808080]">
          HangHillStudio — Reverse Render Engine
        </p>
      </footer>

      {/* History Sidebar */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity animate-in fade-in duration-300" onClick={() => setIsHistoryOpen(false)} />
          <div className="relative w-full sm:max-w-sm bg-[#1b1b1b] h-full shadow-2xl border-l border-[#808080]/10 flex flex-col animate-in slide-in-from-right duration-300">
            <div className="p-5 border-b border-[#808080]/10 bg-[#292929]/50">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  History
                </h2>
                <button onClick={() => setIsHistoryOpen(false)} className="text-[#808080] hover:text-white transition-colors p-1 rounded-lg hover:bg-[#292929]">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <div className="flex items-center gap-1 bg-[#1b1b1b] rounded-lg p-1 border border-[#808080]/10">
                {(['all', 'saved', 'liked_assets'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setHistoryFilter(f as any)}
                    className={`flex-1 py-1 rounded-md text-[9px] font-bold uppercase tracking-widest transition-all ${historyFilter === f
                      ? 'bg-[#ffa31a] text-[#1b1b1b]'
                      : 'text-[#808080] hover:text-white'
                      }`}
                  >
                    {f === 'saved' ? '⭐ Sessions' : f === 'liked_assets' ? '❤ Assets' : 'All'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#1b1b1b]">
              {historyFilter === 'liked_assets' ? (
                // GLOBAL LIKED ASSETS GRID
                <div className="grid grid-cols-2 gap-3 pb-8">
                  {history.flatMap(session =>
                    Object.entries(session.assets || {})
                      .filter(([_, asset]: [string, any]) => asset.liked)
                      .map(([filename, asset]: [string, any]) => ({
                        ...asset,
                        filename,
                        sessionId: session.id,
                        url: `/history/${session.id}/${filename}`
                      }))
                  ).length === 0 ? (
                    <div className="col-span-2 text-center py-20 text-[#808080]">
                      <p className="text-sm">No liked assets yet.</p>
                      <p className="text-[10px] mt-2 text-[#808080] uppercase tracking-widest">Heart images in your sessions to see them here</p>
                    </div>
                  ) : (
                    history.flatMap(session =>
                      Object.entries(session.assets || {})
                        .filter(([_, asset]: [string, any]) => asset.liked)
                        .map(([filename, asset]: [string, any]) => ({
                          ...asset,
                          filename,
                          sessionId: session.id,
                          url: `/history/${session.id}/${filename}`
                        }))
                    ).map((asset) => (
                      <div
                        key={asset.url}
                        onClick={() => {
                          const s = history.find(h => h.id === asset.sessionId);
                          if (s) loadFromHistory(s);
                        }}
                        className="group relative cursor-pointer hover:scale-[1.02] transition-all"
                      >
                        <div className="aspect-square rounded-lg overflow-hidden border border-[#808080]/20 group-hover:border-[#ffa31a]/50 relative bg-[#121212]">
                          <img
                            src={asset.url}
                            alt="Liked asset"
                            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                            onError={(e) => {
                              // Hide broken image cards
                              (e.target as HTMLImageElement).parentElement?.parentElement?.style.setProperty('display', 'none');
                            }}
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-black/80 p-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            <p className="text-[10px] text-white font-bold leading-tight truncate">
                              {asset.filename.split('.')[0]}
                            </p>
                            <p className="text-[7px] text-[#ffa31a]/70 font-medium uppercase mt-0.5">
                              {asset.sessionId}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  {history.flatMap(session =>
                    Object.entries(session.assets || {})
                      .filter(([_, asset]: [string, any]) => asset.liked)
                  ).length > 0 && (
                      <div className="col-span-2 mt-4 pt-4 border-t border-[#808080]/10">
                        <button
                          onClick={handleClearAllLikes}
                          className="text-[10px] text-rose-400/60 hover:text-rose-400 uppercase tracking-widest font-bold w-full text-center py-2 rounded-lg hover:bg-rose-500/5 transition-colors"
                        >
                          Clear All Liked Assets
                        </button>
                      </div>
                    )}
                </div>
              ) : history.filter(item => historyFilter === 'all' || favoritedSessions.has(item.id)).length === 0 ? (
                <div className="text-center py-20 text-[#808080]">
                  <p className="text-sm">No history yet.</p>
                  <p className="text-[10px] mt-2 text-[#808080] uppercase tracking-widest">Analyze an image to begin</p>
                </div>
              ) : (
                history.filter(item => historyFilter === 'all' || favoritedSessions.has(item.id)).map((item) => (
                  <div
                    key={item.id}
                    className="group border border-transparent card p-3 border-[#808080]/10 hover:border-[#ffa31a]/30 cursor-pointer bg-[#292929]/40 hover:bg-[#292929]/80 transition-all active:scale-[0.98] relative"
                  >
                    {/* Favorite star */}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleToggleFavorite(item.id); }}
                      className={`absolute top-2 right-2 z-10 w-8 h-8 flex items-center justify-center rounded-full border transition-all hover:scale-110 active:scale-95 ${favoritedSessions.has(item.id)
                        ? 'bg-amber-400/20 border-amber-400/50 text-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
                        : 'bg-black/40 backdrop-blur-sm border-white/10 text-white/30 hover:text-amber-400 hover:border-amber-400/30'
                        }`}
                      title={favoritedSessions.has(item.id) ? 'Remove from Saved' : 'Save session'}
                    >
                      <span className="text-lg leading-none">{favoritedSessions.has(item.id) ? '⭐' : '☆'}</span>
                    </button>
                    <div onClick={() => loadFromHistory(item)} className="flex gap-4">
                      {item.sourceImagePreview ? (
                        <div className="w-16 h-16 rounded overflow-hidden flex-shrink-0 border border-[#1b1b1b]/50 bg-[#1b1b1b]">
                          <img src={item.sourceImagePreview} alt="Source" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded bg-[#1b1b1b] flex items-center justify-center text-[#808080]">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <polyline points="21 15 16 10 5 21" />
                          </svg>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col h-full justify-between">
                          <div>
                            <p className="text-[10px] text-[#808080] mb-1">{item.timestamp}</p>
                            <p className="text-xs font-bold text-[#ffffff]/70 truncate group-hover:text-[#ffa31a] transition-colors">
                              {item.analysisModel}
                            </p>
                          </div>
                          <p className="text-[10px] text-[#808080] mt-2 line-clamp-2 leading-relaxed">
                            {item.analysisData.deconstructive_report?.slice(0, 100)}...
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="p-4 border-t border-[#808080]/10 bg-[#292929]/50">
              <button
                onClick={() => {
                  if (confirm('Clear all history?')) {
                    localStorage.removeItem('antigravity_history');
                    setHistory([]);
                  }
                }}
                className="text-[10px] text-rose-400/60 hover:text-rose-400 uppercase tracking-widest font-bold w-full text-center py-2 rounded-lg hover:bg-rose-500/5 transition-colors"
              >
                Clear All History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm animate-fade-in"
          onClick={() => setLightboxImage(null)}
          onKeyDown={(e) => e.key === 'Escape' && setLightboxImage(null)}
          tabIndex={0}
          style={{ cursor: 'zoom-out' }}
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-full bg-[#1b1b1b] border border-[#808080]/30 text-[#808080] hover:text-white hover:border-[#ffa31a]/50 transition-all z-10"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <img
            src={lightboxImage}
            alt="Full size"
            className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl shadow-black"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
