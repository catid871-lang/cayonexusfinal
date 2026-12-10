/**
 * Contrôleur vanilla JS minimal des animations « Classique Cayo ».
 * - Gère l'affichage de la couverture (attente max 1.5s police + photo, une seule fois)
 * - Calcule dynamiquement le tracé SVG exact à ~6px autour de l'arche asymétrique
 * - Met en pause le zoom continu 20s hors viewport ou onglet masqué
 * - Révèle les blocs `[data-reveal]` une seule fois via un unique IntersectionObserver
 */

const ARCH_OUTSET_PX = 6;
const ARCH_RADIUS_TR = { rx: 195, ry: 245 };
const ARCH_RADIUS_BL = { rx: 170, ry: 245 };
const MAX_COVER_WAIT_MS = 1500;
const INTRO_DURATION_MS = 3300;

export function computeAsymmetricArchPath(width: number, height: number): {
  viewBox: string;
  path: string;
} {
  const pad = ARCH_OUTSET_PX;
  const ow = Math.max(20, Math.round((width + pad * 2) * 10) / 10);
  const oh = Math.max(20, Math.round((height + pad * 2) * 10) / 10);

  // CSS border-radius clamping rule: scale down proportionally if radii exceed box dimensions
  const scale = Math.min(
    1,
    width / Math.max(1, ARCH_RADIUS_TR.rx),
    width / Math.max(1, ARCH_RADIUS_BL.rx),
    height / Math.max(1, ARCH_RADIUS_TR.ry + ARCH_RADIUS_BL.ry),
  );

  const rxTR = ARCH_RADIUS_TR.rx * scale + pad;
  const ryTR = ARCH_RADIUS_TR.ry * scale + pad;
  const rxBL = ARCH_RADIUS_BL.rx * scale + pad;
  const ryBL = ARCH_RADIUS_BL.ry * scale + pad;

  const startY = Math.max(0, Math.round((oh - ryBL) * 10) / 10);
  const topArchStartX = Math.max(0, Math.round((ow - rxTR) * 10) / 10);
  const bottomArchEndX = Math.min(ow, Math.round(rxBL * 10) / 10);

  // Tracé depuis le bas-gauche vers le haut puis tout autour dans le sens horaire
  const path = [
    `M 0 ${startY}`,
    `L 0 0`,
    `L ${topArchStartX} 0`,
    `A ${rxTR.toFixed(1)} ${ryTR.toFixed(1)} 0 0 1 ${ow} ${ryTR.toFixed(1)}`,
    `L ${ow} ${oh}`,
    `L ${bottomArchEndX} ${oh}`,
    `A ${rxBL.toFixed(1)} ${ryBL.toFixed(1)} 0 0 1 0 ${startY}`,
    'Z',
  ].join(' ');

  return {
    viewBox: `0 0 ${ow} ${oh}`,
    path,
  };
}

export function initClassicCayoAnimations(rootEl: HTMLElement): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  let destroyed = false;
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const coverEl = rootEl.querySelector<HTMLElement>('[data-cayo-cover="true"]');
  const archBoxEl = rootEl.querySelector<HTMLElement>('[data-cayo-arch-box="true"]');
  const archSvgEl = rootEl.querySelector<SVGSVGElement>('[data-cayo-arch-svg="true"]');

  // 1. Synchronisation géométrique de l'arche SVG (~6px à l'extérieur)
  const updateArchGeometry = () => {
    if (!archBoxEl || !archSvgEl) return;
    const rect = archBoxEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const { viewBox, path } = computeAsymmetricArchPath(rect.width, rect.height);
    archSvgEl.setAttribute('viewBox', viewBox);
    const paths = archSvgEl.querySelectorAll<SVGPathElement>('path');
    paths.forEach((p) => p.setAttribute('d', path));
  };

  updateArchGeometry();
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && archBoxEl) {
    resizeObserver = new ResizeObserver(() => {
      updateArchGeometry();
    });
    resizeObserver.observe(archBoxEl);
  }

  // 2. Séquence d'ouverture de la couverture (une seule fois, max 1.5s d'attente font + photo)
  let introDoneTimer: number | undefined;
  let maxWaitTimer: number | undefined;
  let introStarted = false;
  const imgWaitCleanups: Array<() => void> = [];

  const startIntro = () => {
    if (destroyed || introStarted || !coverEl) return;
    introStarted = true;
    while (imgWaitCleanups.length > 0) {
      imgWaitCleanups.pop()?.();
    }
    if (maxWaitTimer !== undefined) {
      window.clearTimeout(maxWaitTimer);
      maxWaitTimer = undefined;
    }

    rootEl.classList.add('is-cayo-intro-started');

    if (prefersReduced || window.scrollY > 36) {
      coverEl.classList.add('is-intro-done');
      return;
    }

    coverEl.classList.add('is-intro-active');
    introDoneTimer = window.setTimeout(() => {
      if (!destroyed && coverEl) {
        coverEl.classList.remove('is-intro-active');
        coverEl.classList.add('is-intro-done');
      }
    }, INTRO_DURATION_MS);
  };

  const waitForImageElement = (selector: string, expectedAttr: string): Promise<void> =>
    new Promise<void>((resolve) => {
      let resolved = false;
      let mo: MutationObserver | null = null;
      let currentImg: HTMLImageElement | null = null;

      const done = () => {
        if (resolved) return;
        resolved = true;
        mo?.disconnect();
        if (currentImg) {
          currentImg.removeEventListener('load', done);
          currentImg.removeEventListener('error', done);
        }
        resolve();
      };
      imgWaitCleanups.push(done);

      const check = () => {
        if (destroyed || resolved) {
          done();
          return;
        }
        const img = rootEl.querySelector<HTMLImageElement>(selector);
        if (!img) {
          if (rootEl.getAttribute(expectedAttr) !== 'true') {
            done();
          }
          return;
        }
        if (img.complete) {
          done();
          return;
        }
        if (currentImg !== img) {
          if (currentImg) {
            currentImg.removeEventListener('load', done);
            currentImg.removeEventListener('error', done);
          }
          currentImg = img;
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }
      };

      check();
      if (!resolved && typeof MutationObserver !== 'undefined') {
        mo = new MutationObserver(() => check());
        mo.observe(rootEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [expectedAttr, 'src'],
        });
      }
    });

  if (coverEl) {
    if (prefersReduced || window.scrollY > 36) {
      startIntro();
    } else {
      const waitFonts =
        document.fonts && document.fonts.ready
          ? document.fonts.ready.catch(() => undefined)
          : Promise.resolve();

      const waitCoverImg = waitForImageElement('[data-cayo-arch-img="true"]', 'data-cayo-cover-expected');
      const waitBackdropImg = waitForImageElement(
        '[data-cayo-backdrop-img="true"]',
        'data-cayo-backdrop-expected',
      );

      const timeoutPromise = new Promise<void>((resolve) => {
        maxWaitTimer = window.setTimeout(resolve, MAX_COVER_WAIT_MS);
      });

      void Promise.race([
        Promise.all([waitFonts, waitCoverImg, waitBackdropImg]),
        timeoutPromise,
      ]).then(() => {
        window.requestAnimationFrame(() => startIntro());
      });
    }
  }

  // 3. Pause automatique du zoom lent 20s hors viewport ou onglet masqué
  let coverVisibleInViewport = true;
  const syncCoverPauseState = () => {
    if (!coverEl) return;
    const isTabHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    coverEl.classList.toggle('is-cover-paused', !coverVisibleInViewport || isTabHidden);
  };

  let coverZoomObserver: IntersectionObserver | null = null;
  if (coverEl && typeof IntersectionObserver !== 'undefined') {
    coverZoomObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          coverVisibleInViewport = entry.isIntersecting;
          syncCoverPauseState();
        }
      },
      { threshold: 0.02 },
    );
    coverZoomObserver.observe(coverEl);
  }
  document.addEventListener('visibilitychange', syncCoverPauseState);

  // 4. Révélations au scroll : un seul IntersectionObserver (threshold: 0.15, rootMargin: '0px 0px -8% 0px')
  const observedSet = new WeakSet<Element>();
  const settledListeners = new Map<Element, (e: TransitionEvent) => void>();

  const revealElement = (el: HTMLElement) => {
    if (el.classList.contains('is-visible')) return;
    el.classList.add('is-visible');

    const onEnd = (ev: TransitionEvent) => {
      if (ev.target !== el) return;
      if (ev.propertyName !== 'opacity' && ev.propertyName !== 'transform') return;
      el.classList.add('is-settled');
      el.removeEventListener('transitionend', onEnd);
      settledListeners.delete(el);
    };
    settledListeners.set(el, onEnd);
    el.addEventListener('transitionend', onEnd);
  };

  let revealObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined' && !prefersReduced) {
    revealObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            revealElement(entry.target as HTMLElement);
            obs.unobserve(entry.target);
          }
        }
      },
      {
        threshold: 0.15,
        rootMargin: '0px 0px -8% 0px',
      },
    );
  }

  const scanAndObserveReveals = () => {
    const nodes = rootEl.querySelectorAll<HTMLElement>('[data-reveal]');
    nodes.forEach((node) => {
      if (observedSet.has(node)) return;
      observedSet.add(node);
      if (prefersReduced || !revealObserver || node.getBoundingClientRect().bottom < 0) {
        node.classList.add('is-visible', 'is-settled');
      } else {
        revealObserver.observe(node);
      }
    });
  };

  scanAndObserveReveals();

  let mutationObserver: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined') {
    mutationObserver = new MutationObserver(() => {
      scanAndObserveReveals();
    });
    mutationObserver.observe(rootEl, { childList: true, subtree: true });
  }

  return () => {
    destroyed = true;
    while (imgWaitCleanups.length > 0) {
      imgWaitCleanups.pop()?.();
    }
    if (introDoneTimer !== undefined) window.clearTimeout(introDoneTimer);
    if (maxWaitTimer !== undefined) window.clearTimeout(maxWaitTimer);
    rootEl.classList.remove('is-cayo-intro-started');
    coverEl?.classList.remove('is-intro-active', 'is-intro-done', 'is-cover-paused');
    resizeObserver?.disconnect();
    coverZoomObserver?.disconnect();
    revealObserver?.disconnect();
    mutationObserver?.disconnect();
    document.removeEventListener('visibilitychange', syncCoverPauseState);
    settledListeners.forEach((fn, el) => {
      (el as HTMLElement).removeEventListener('transitionend', fn);
    });
    settledListeners.clear();
  };
}
