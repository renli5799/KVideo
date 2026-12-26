'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { profiledKey } from '@/lib/utils/profile-storage';
import type { FriendProfile, TrackedFlight } from './types';

interface FlightState {
  flights: TrackedFlight[];
  friends: FriendProfile[];
  recents: string[];
  seeded: boolean;
}

interface FlightActions {
  addFlight: (flight: TrackedFlight) => void;
  updateFlight: (id: string, patch: Partial<TrackedFlight>) => void;
  removeFlight: (id: string) => void;
  setLive: (id: string, live: TrackedFlight['live']) => void;
  addRecent: (query: string) => void;
  setFriends: (friends: FriendProfile[]) => void;
  markSeeded: () => void;
  clearAll: () => void;
}

type FlightStore = FlightState & FlightActions;

const DEMO_FRIENDS: FriendProfile[] = [
  { id: 'mom', name: '媽媽', flights: [] },
  { id: 'kai', name: '阿凱', flights: [] },
];

export const useFlightStore = create<FlightStore>()(
  persist(
    (set, get) => ({
      flights: [],
      friends: DEMO_FRIENDS,
      recents: [],
      seeded: false,
      addFlight: (flight) => {
        const exists = get().flights.some((item) => item.id === flight.id);
        if (exists) {
          set({
            flights: get().flights.map((item) => (item.id === flight.id ? { ...item, ...flight } : item)),
          });
          return;
        }
        set({ flights: [flight, ...get().flights] });
      },
      updateFlight: (id, patch) => {
        set({
          flights: get().flights.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        });
      },
      removeFlight: (id) => set({ flights: get().flights.filter((item) => item.id !== id) }),
      setLive: (id, live) => {
        set({
          flights: get().flights.map((item) => (item.id === id ? { ...item, live } : item)),
        });
      },
      addRecent: (query) => {
        const next = [query, ...get().recents.filter((item) => item !== query)].slice(0, 8);
        set({ recents: next });
      },
      setFriends: (friends) => set({ friends }),
      markSeeded: () => set({ seeded: true }),
      clearAll: () => set({ flights: [], recents: [], friends: DEMO_FRIENDS, seeded: false }),
    }),
    {
      name: profiledKey('kvideo-flights'),
      partialize: (state) => ({
        flights: state.flights.map(({ live: _live, ...rest }) => rest),
        friends: state.friends,
        recents: state.recents,
        seeded: state.seeded,
      }),
    }
  )
);
