/* Pont avec l'appli Android (mobile/android-src/RihlaPlugin.java). L'appli affiche ce site : le même code tourne donc aussi dans un navigateur, sans pont. */
const cap = globalThis.Capacitor;

/** Vrai dans l'appli Android. */
export const inApp = !!cap?.isNativePlatform?.();
/** Vrai si l'appli installée contient le module Rihla ; les versions d'avant ne l'ont pas. */
export const hasNative = inApp && (cap.PluginHeaders || []).some(p => p.name === 'Rihla');
/** Appelle une méthode du module. */
export const native = (method, options = {}) => cap.nativePromise('Rihla', method, options);
