
import React, { useState, useCallback } from 'react';
import JSZip from 'jszip';
import { Header } from './components/Header';
import { ApiKeyManager } from './components/ApiKeyManager';
import { GeneratorControls } from './components/GeneratorControls';
import { ImageDisplay } from './components/ImageDisplay';
import { useApiKeyManager } from './hooks/useApiKeyManager';
import { generateMascotImage } from './services/geminiService';
import type { GenerationParams, GeneratedImage } from './types';
import { DownloadIcon } from './components/Icons';


export default function App() {
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);

  const {
    apiKeys,
    activeKey,
    addKey,
    removeKey,
    setActiveKey,
    rotateToNextKey,
  } = useApiKeyManager();

  const handleGenerate = useCallback(async (params: GenerationParams) => {
    setIsLoading(true);
    setError(null);
    setProgressMessage(null);
    setGeneratedImages([]);

    const prompts = params.mascotTypes;
    const currentGenerated: GeneratedImage[] = [];

    let currentKey = activeKey;

    for (let i = 0; i < prompts.length; i++) {
        const mascotType = prompts[i];
        const fullPrompt = `Create a modern, high-impact mascot logo of a ${mascotType}.
Style: Clean vector art, esports logo, gaming brand identity.
Composition: Symmetrical, centered, front-facing bust shot, logo-ready.
Background: Pure white background (#FFFFFF).
Details:
- The mascot should have a strong, confident, or energetic expression suitable for a gaming brand.
- Use a high-contrast, bold color palette.
- Outlines must be sharp, confident, and clean.
- Shading should be smooth and simple, avoiding gradients.
- Any accessories should be modern and fit the gaming/esports theme (e.g., headphones, hoodies, armor), but only if appropriate for the mascot.
- The final image must be a professional, logo-ready mascot illustration.
- Do not include any text, complex backgrounds, or photorealistic details. The mascot should be the sole focus.`;

        if (prompts.length > 1) {
          setProgressMessage(`Generating ${i + 1} of ${prompts.length} mascots...`);
        } else {
          setProgressMessage('Generating your mascot...');
        }
        
        let success = false;
        let attempts = 0;
        const validKeys = apiKeys.filter(k => k.isValid);

        if (validKeys.length === 0) {
            setError('No valid API keys. Please add a valid key.');
            break; 
        }

        while (!success && attempts < validKeys.length) {
            if (!currentKey) {
                setError(`No valid key available for prompt ${i + 1}. Stopping.`);
                break;
            }
            try {
                const imageData = await generateMascotImage(fullPrompt, currentKey.key);
                currentGenerated.push({ prompt: mascotType, dataUrl: imageData });
                setGeneratedImages([...currentGenerated]);
                success = true;
            } catch (err) {
                const error = err as Error;
                console.error(`Attempt ${attempts + 1} failed for prompt "${mascotType}" with key ${currentKey.key.slice(0, 8)}...:`, error);
                
                if (error.message.includes('429') || error.message.toLowerCase().includes('rate limit')) {
                    attempts++;
                    const nextKey = rotateToNextKey();
                    currentKey = nextKey;
                } else {
                    // Non-retriable error for this prompt
                    setError(`Failed on prompt "${mascotType}": ${error.message}`);
                    break;
                }
            }
        }
        if (!success) {
            console.error(`Failed to generate image for prompt "${mascotType}" after all attempts.`);
            if(!error) {
                 setError(`Failed to generate "${mascotType}" after trying all valid keys.`);
            }
            break; // Stop generation if one image fails
        }
    }

    setProgressMessage(null);
    setIsLoading(false);
  }, [apiKeys, activeKey, rotateToNextKey, error]);

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    let manifestContent = 'Mascot Generation Manifest\n===========================\n\n';
    
    generatedImages.forEach((image, index) => {
        const safePrompt = image.prompt.replace(/[^a-z0-9]/gi, '_').toLowerCase().substring(0, 50);
        const filename = `mascot_${index + 1}_${safePrompt || 'untitled'}.png`;
        const base64Data = image.dataUrl.split(',')[1];
        
        zip.file(filename, base64Data, { base64: true });

        manifestContent += `File: ${filename}\nPrompt: ${image.prompt}\n\n`;
    });
    
    zip.file('manifest.txt', manifestContent);

    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = 'mascots_export.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handleDownloadSingleImage = useCallback((image: GeneratedImage) => {
    const safePrompt = image.prompt.replace(/[^a-z0-9]/gi, '_').toLowerCase().substring(0, 50);
    const filename = `mascot_${safePrompt || 'untitled'}.png`;
    const link = document.createElement('a');
    link.href = image.dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);


  return (
    <div className="min-h-screen bg-gray-900 font-sans">
      <Header onOpenKeyManager={() => setIsManagerOpen(true)} />
      <main className="p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-7xl mx-auto">
          <GeneratorControls onGenerate={handleGenerate} isLoading={isLoading} hasValidKeys={apiKeys.some(k => k.isValid)} />
          <div className="flex flex-col gap-4">
            <ImageDisplay
              images={generatedImages}
              isLoading={isLoading}
              error={error}
              progressMessage={progressMessage}
              onDownloadSingle={handleDownloadSingleImage}
            />
            {generatedImages.length > 1 && !isLoading && (
              <div className="text-center">
                  <button 
                      onClick={handleDownloadZip}
                      className="inline-flex items-center gap-3 py-3 px-6 bg-green-600 text-white font-bold rounded-md hover:bg-green-700 transition-all duration-300 disabled:opacity-50"
                  >
                      <DownloadIcon className="w-6 h-6" />
                      Download All as .ZIP
                  </button>
              </div>
            )}
          </div>
        </div>
      </main>
      <ApiKeyManager
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
        apiKeys={apiKeys}
        activeKey={activeKey}
        onAddKey={addKey}
        onRemoveKey={removeKey}
        onSetActiveKey={setActiveKey}
      />
    </div>
  );
}
