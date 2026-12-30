'use client';

import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';
import type { FeatureKey, SiteFeatures } from '@/types/appearance';
import { deviceNow, onDevice } from '@/lib/design/devices';
import { isOn } from '@/lib/design/features';
import { gateOf, type Gate } from '@/lib/features';

/** Functions of the shop that are switched off or limited to some devices (Appearance > Website features). */
const FeaturesContext = createContext<SiteFeatures>({});
export const FeaturesProvider = ({ features, children }: { features: SiteFeatures; children: ReactNode }) => <FeaturesContext value={features}>{children}</FeaturesContext>;

export const useFeatures = () => use(FeaturesContext);
export const useFeature = (key: FeatureKey): Gate => gateOf(use(FeaturesContext), key);
/** For what a class cannot hide, such as the answer to a click: is it on for the device of this window? */
export function useFeatureHere(key: FeatureKey) {
  const features = use(FeaturesContext);
  return useSyncExternalStore(onDevice, () => isOn(features, key, deviceNow()), () => isOn(features, key));
}

/** Shows its children only where visitors have this function. `block`: they are one part of a page, with a distance to the others. */
export function Feature({ name, block, children }: { name: FeatureKey; block?: boolean; children: ReactNode }) {
  const { isOn: shown, only } = useFeature(name);
  if (!shown) return null;
  return only ? <div className={block ? only : `contents ${only}`}>{children}</div> : children;
}
