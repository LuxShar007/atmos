/*!
ReactDrops Component License 1.0

Copyright (c) 2026 ReactDrops

1. Scope and definitions

This license applies to ReactDrops software and associated documentation that
expressly carry this license or are distributed under a LICENSE file containing
it (the "Software"). "Licensor" means the copyright holder granting rights in
the Software, and only to the extent that holder has authority to grant them.
"You" means the individual or entity exercising these rights.

An "End Product" is a website, application, service, or other finished project
whose primary purpose is something other than providing reusable components,
source code, templates, or development assets to others.

2. Permitted uses

Subject to this license, Licensor grants You a worldwide, non-exclusive,
royalty-free license to use, copy, modify, and incorporate the Software into
unlimited personal, internal, and commercial End Products. You may charge for
End Products, subscriptions, development services, and work for clients.

You may distribute the Software as an integrated part of an End Product,
including in browser-delivered JavaScript. You may provide End Product source
code to a client, and share the Software with employees and contractors who
need it to develop or maintain End Products. Those recipients may use the
Software for those purposes subject to this license. This permission does not
authorize them to redistribute the Software as a reusable development asset.

3. Restricted redistribution

Unless You obtain separate written permission from Licensor, You may not sell,
sublicense, publish, share, or otherwise redistribute the Software, or a
substantial portion of it, whether unchanged or modified:

(a) as a standalone component, component library, UI kit, source-code bundle,
    registry, or other collection of reusable development assets;
(b) as part of a theme, template, starter project, or similar product offered
    to multiple recipients for reuse in their own projects; or
(c) through a builder or generation service that offers the Software as
    reusable blocks or source-code exports for others' projects.

These restrictions apply to paid and free redistribution. Renaming, restyling,
repackaging, translating, or modifying the Software does not remove them.
Building separate finished websites or applications for multiple clients is
permitted; offering a reusable template or kit containing the Software is not.

Public source-code hosting by Licensor is not permission to republish the
Software under another license. This license does not override any separate
rights granted directly by Licensor or applicable code-hosting terms.

4. Notices and ownership

Retain this license and applicable copyright and third-party notices in source
copies of the Software and permitted source distributions. No visible credit
or ReactDrops logo is required in an End Product's user interface.

Licensor retains ownership of its Software. You retain rights in Your own
contributions, subject to the license for any incorporated Software. No rights
to trademarks, trade names, or logos are granted by this license.

5. Third-party materials and separate grants

Dependencies, fonts, images, videos, and other third-party materials remain
subject to their respective licenses. Separately identified third-party code
is licensed under its stated terms, and these restrictions do not limit rights
granted by its copyright holders. Retain all required third-party notices.
Demo media are not licensed by this document; obtain Your own permission or
replace them with media You are entitled to use.

This license does not revoke rights granted under other valid licenses. It does
not assert ownership of third-party work or grant rights Licensor lacks.

6. Termination

The permissions granted here continue unless terminated for a material breach.
If You fail to cure a material breach within 30 days after receiving written
notice from Licensor, Your permissions terminate. On termination, cease uses
and distributions requiring this license. Rights under independently granted
licenses and rights that applicable law does not allow to be restricted remain
unaffected. Sections 3 through 7 survive termination.

7. Disclaimer

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT. TO THE MAXIMUM EXTENT
PERMITTED BY APPLICABLE LAW, LICENSOR AND CONTRIBUTORS SHALL NOT BE LIABLE FOR
ANY CLAIM, DAMAGES, OR OTHER LIABILITY, WHETHER IN CONTRACT, TORT, OR OTHERWISE,
ARISING FROM, OUT OF, OR IN CONNECTION WITH THE SOFTWARE OR ITS USE.

This license does not limit rights or exceptions that applicable law makes
non-waivable. No other permissions are granted by implication.
*/

'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  createGlassSlabLogoRenderer,
  glassSlabLogoColorPresets,
  glassSlabLogoDefaults,
  normalizeGlassSlabLogo,
  type GlassSlabLogoRenderer,
  type GlassSlabLogoTuning,
} from './glass-slab-logo-renderer';
import { liquidGlassLogoVideoTime } from '../liquid-glass-logo/liquid-glass-logo-video';
import './glass-slab-logo.css';

export type GlassSlabLogoHandle = {
  /** Play the bottom-to-top expansion again. */
  replay: () => void;
  seek: (seconds: number) => void;
  pause: () => void;
  play: () => void;
};
export type GlassSlabLogoProps = Partial<GlassSlabLogoTuning> & {
  /** Palette preset; explicit color props override it. */
  colorPreset?: keyof typeof glassSlabLogoColorPresets;
  paused?: boolean;
  backgroundImage?: string;
  backgroundVideo?: string;
  backgroundVideoStart?: number;
  backgroundVideoEnd?: number;
  backgroundX?: number;
  backgroundY?: number;
  backgroundScale?: number;
  backgroundTint?: string;
  backgroundTintOpacity?: number;
  /** Blend the glass toward its solid palette colors over a background photo, from 0 to 1. */
  colorOpacity?: number;
  onReady?: () => void;
  /** Called after the first frame of each logo has been drawn. */
  onLogoReady?: (logo: string) => void;
  height?: number | string;
  className?: string;
  style?: CSSProperties;
  /** Accessible name; defaults to "Logo". */
  'aria-label'?: string;
};

/**
 * Turns any logo into a stack of real glass discs: each horizontal run of the
 * logo becomes a tinted disc, ray traced with refraction, Fresnel reflection,
 * total internal reflection and absorption, seen from below like a product
 * shot on a lit card.
 */
export const GlassSlabLogo = forwardRef<GlassSlabLogoHandle, GlassSlabLogoProps>(
  function GlassSlabLogo(
    {
      colorPreset = 'citrus',
      paused = false,
      backgroundImage,
      backgroundVideo,
      backgroundVideoStart = 0,
      backgroundVideoEnd,
      backgroundX = 0,
      backgroundY = 0,
      backgroundScale = 1,
      backgroundTint = '#000000',
      backgroundTintOpacity = 0,
      colorOpacity = 0,
      onReady,
      onLogoReady,
      height,
      className = '',
      style,
      'aria-label': label = 'Logo',
      ...overrides
    },
    ref,
  ) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const image = useRef<HTMLImageElement>(null);
    const video = useRef<HTMLVideoElement>(null);
    const videoTime = useRef(0);
    const playback = useRef(!paused);
    const section = useRef({ start: backgroundVideoStart, end: backgroundVideoEnd });
    section.current = { start: backgroundVideoStart, end: backgroundVideoEnd };
    const engine = useRef<GlassSlabLogoRenderer | null>(null);
    const [ready, setReady] = useState(false);
    const readyCallback = useRef(onReady);
    readyCallback.current = onReady;
    const logoReadyCallback = useRef(onLogoReady);
    logoReadyCallback.current = onLogoReady;
    const [fallback, setFallback] = useState(false);
    const tuning = normalizeGlassSlabLogo({
      ...glassSlabLogoDefaults,
      ...glassSlabLogoColorPresets[colorPreset],
      ...Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined)),
    });
    const hasMedia = Boolean(backgroundImage || backgroundVideo);
    const rendered = hasMedia ? { ...tuning, backgroundColor: 'transparent' } : tuning;
    const key = JSON.stringify(rendered);
    const latest = useRef(rendered);
    latest.current = rendered;
    const seekVideo = (seconds: number) => {
      videoTime.current = Math.max(0, seconds);
      const media = video.current;
      if (!media || media.readyState < 1) return;
      const { start, end } = section.current;
      const target = liquidGlassLogoVideoTime(videoTime.current, media.duration, start, end);
      if (Math.abs(media.currentTime - target) > 0.001) media.currentTime = target;
    };
    const playVideo = () => {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        void video.current?.play().catch(() => {});
    };
    const start = () => {
      playback.current = true;
      engine.current?.play();
      playVideo();
    };
    const stop = () => {
      playback.current = false;
      engine.current?.pause();
      video.current?.pause();
    };
    useImperativeHandle(
      ref,
      () => ({
        replay() {
          engine.current?.replay();
          seekVideo(0);
          start();
        },
        seek(seconds) {
          stop();
          engine.current?.seek(seconds);
          seekVideo(seconds);
        },
        pause: stop,
        play: start,
      }),
      [],
    );
    useEffect(() => {
      if (!canvas.current) return;
      const renderer = createGlassSlabLogoRenderer(canvas.current, latest.current, {
        paused,
        onReady: () => {
          setReady(true);
          setFallback(false);
          readyCallback.current?.();
        },
        onLogoReady: (logo) => logoReadyCallback.current?.(logo),
        onFallback: () => setFallback(true),
      });
      engine.current = renderer;
      return () => {
        renderer?.dispose();
        engine.current = null;
      };
    }, []);
    useEffect(() => engine.current?.update(latest.current), [key]);
    useEffect(() => {
      if (paused) stop();
      else start();
    }, [paused]);
    useEffect(() => {
      const media = video.current;
      if (!media) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      let frame = 0;
      const sync = () => {
        if (reduced.matches) media.pause();
        else if (playback.current) playVideo();
      };
      const watch = () => {
        const { start, end } = section.current;
        if (end !== undefined && (media.currentTime >= end || media.currentTime < start - 0.01))
          seekVideo(0);
        frame = requestAnimationFrame(watch);
      };
      const loaded = () => {
        seekVideo(videoTime.current);
        sync();
      };
      const cancel = () => cancelAnimationFrame(frame);
      const watchPlaying = () => {
        cancel();
        frame = requestAnimationFrame(watch);
      };
      media.addEventListener('loadedmetadata', loaded);
      media.addEventListener('play', watchPlaying);
      media.addEventListener('pause', cancel);
      reduced.addEventListener('change', sync);
      if (media.readyState >= 1) loaded();
      return () => {
        cancel();
        media.removeEventListener('loadedmetadata', loaded);
        media.removeEventListener('play', watchPlaying);
        media.removeEventListener('pause', cancel);
        reduced.removeEventListener('change', sync);
      };
    }, [backgroundVideo]);
    useEffect(() => {
      if (video.current?.paused) seekVideo(videoTime.current);
    }, [backgroundVideoStart, backgroundVideoEnd]);
    const photoColorOpacity =
      backgroundImage && !backgroundVideo && Number.isFinite(colorOpacity)
        ? Math.max(0, Math.min(1, colorOpacity))
        : 0;
    const refractsMedia =
      hasMedia &&
      (photoColorOpacity > 0 ||
        tuning.clearGlass ||
        tuning.reflectivity > 0 ||
        tuning.oilFinish !== 'none');
    useEffect(() => {
      const media = video.current;
      const source = media ?? image.current;
      const renderer = engine.current;
      if (!refractsMedia || !source || !renderer) {
        renderer?.setBackdrop(null);
        return;
      }
      const sync = () =>
        renderer.setBackdrop({
          source,
          backgroundColor: tuning.backgroundColor,
          backgroundX,
          backgroundY,
          backgroundScale,
          backgroundTint,
          backgroundTintOpacity,
          colorOpacity: photoColorOpacity,
        });
      const events = media
        ? ['loadeddata', 'seeked', 'play', 'pause', 'ended', 'emptied', 'error']
        : ['load', 'error'];
      for (const event of events) source.addEventListener(event, sync);
      let frame: number | undefined;
      let watching = true;
      if (media?.requestVideoFrameCallback) {
        const watch = () => {
          if (!watching) return;
          sync();
          frame = media.requestVideoFrameCallback(watch);
        };
        frame = media.requestVideoFrameCallback(watch);
      } else if (media) {
        media.addEventListener('timeupdate', sync);
      }
      sync();
      return () => {
        watching = false;
        if (frame !== undefined) media?.cancelVideoFrameCallback(frame);
        media?.removeEventListener('timeupdate', sync);
        for (const event of events) source.removeEventListener(event, sync);
      };
    }, [
      refractsMedia,
      backgroundImage,
      backgroundVideo,
      tuning.backgroundColor,
      backgroundX,
      backgroundY,
      backgroundScale,
      backgroundTint,
      backgroundTintOpacity,
      photoColorOpacity,
    ]);
    const transparent = tuning.backgroundColor === 'transparent';
    const transform = `translate(${Math.max(-100, Math.min(100, backgroundX))}%, ${Math.max(-100, Math.min(100, backgroundY))}%) scale(${Math.max(1, Math.min(3, backgroundScale))})`;
    return (
      <div
        className={`glass-slab-logo ${className}`.trim()}
        role="img"
        aria-label={label}
        data-glass-slab-ready={ready || undefined}
        data-glass-slab-media={hasMedia || undefined}
        data-glass-slab-reflective={refractsMedia || undefined}
        style={
          {
            height,
            '--glass-slab-background': transparent ? 'transparent' : tuning.backgroundColor,
            '--glass-slab-scale': tuning.logoScale,
            ...style,
          } as CSSProperties
        }
      >
        {backgroundVideo ? (
          <video
            ref={video}
            className="glass-slab-logo-media"
            src={backgroundVideo}
            poster={backgroundImage}
            aria-hidden="true"
            tabIndex={-1}
            muted
            playsInline
            loop
            preload="auto"
            style={{ transform }}
          />
        ) : (
          backgroundImage && (
            <img
              ref={image}
              className="glass-slab-logo-media"
              src={backgroundImage}
              alt=""
              style={{ transform }}
            />
          )
        )}
        {hasMedia && (
          <div
            className="glass-slab-logo-media"
            aria-hidden="true"
            style={{
              backgroundColor: backgroundTint,
              opacity: Math.max(0, Math.min(1, backgroundTintOpacity)),
            }}
          />
        )}
        <canvas ref={canvas} aria-hidden="true" />
        {fallback && <img className="glass-slab-logo-fallback" src={tuning.logo} alt="" />}
      </div>
    );
  },
);
