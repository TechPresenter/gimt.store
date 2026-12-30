'use client';

import { useView } from '../shared';
import { VIEWS } from './frame';
import { TestsView } from './tests-view';
import { VisitorsView } from './visitors-view';

export const SpeedPage = () => (useView(VIEWS) === 'visitors' ? <VisitorsView /> : <TestsView />);
