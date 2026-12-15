/**
 * Pinterest oEmbed Service
 * Fetches pin data via Supabase Edge Function (to avoid CORS)
 */

import { supabase } from "@/integrations/supabase/client";

export interface ParsedPinData {
  pinId: string;
  title: string;
  imageUrl: string;
  storageUrl?: string | null;
  authorName: string;
  authorUrl: string;
  sourceUrl: string;
  width: number;
  height: number;
}

export { parsePinterestPinUrl } from './pinterestUrl';
import { parsePinterestPinUrl } from './pinterestUrl';

/**
 * Fetches pin data via Supabase Edge Function (avoids CORS issues)
 */
export async function fetchPinterestPin(pinUrl: string, projectId?: string): Promise<ParsedPinData> {
  const normalizedUrl = parsePinterestPinUrl(pinUrl);

  if (!normalizedUrl) {
    throw new Error('Ogiltig Pinterest pin URL. Använd format: pinterest.com/pin/123456789/');
  }

  try {
    const { data, error } = await supabase.functions.invoke('pinterest-oembed', {
      body: { pinUrl: normalizedUrl, projectId },
    });

    if (error) {
      console.error('Edge function error:', error);
      throw new Error('Kunde inte hämta pin-data. Försök igen senare.');
    }

    if (data.error) {
      if (data.error === 'Pin not found') {
        throw new Error('Pin hittades inte. Kontrollera att URL:en är korrekt.');
      }
      throw new Error(data.error);
    }

    return {
      pinId: data.pinId,
      title: data.title || 'Pinterest pin',
      imageUrl: data.imageUrl,
      storageUrl: data.storageUrl || null,
      authorName: data.authorName || '',
      authorUrl: data.authorUrl || '',
      sourceUrl: data.sourceUrl || normalizedUrl,
      width: data.width || 0,
      height: data.height || 0,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Ett oväntat fel uppstod vid hämtning av pin.');
  }
}

/**
 * Fetches multiple pins
 */
export async function fetchMultiplePins(pinUrls: string[]): Promise<ParsedPinData[]> {
  const results: ParsedPinData[] = [];

  for (const url of pinUrls) {
    try {
      const pinData = await fetchPinterestPin(url);
      results.push(pinData);
    } catch (error) {
      console.error(`Failed to fetch pin ${url}:`, error);
      // Continue with other pins
    }
  }

  return results;
}
