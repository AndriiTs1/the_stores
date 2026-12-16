import "server-only";

import {
  getCurrentRequestState,
  getCurrentAuthEndpointContext,
} from "@better-auth/core/context";
import type { AuthThrottleSnapshot } from "./auth-throttle";

export type AuthThrottleRequestState = Readonly<{
  email: string;
  snapshot: AuthThrottleSnapshot;
}>;

const stateRef = Object.freeze({});

async function getEndpointStates(): Promise<
  WeakMap<object, AuthThrottleRequestState>
> {
  const requestState = await getCurrentRequestState();

  let states = requestState.get(stateRef) as
    | WeakMap<object, AuthThrottleRequestState>
    | undefined;

  if (!states) {
    states = new WeakMap<object, AuthThrottleRequestState>();
    requestState.set(stateRef, states);
  }

  return states;
}

export const authThrottleRequestState = {
  async get(): Promise<AuthThrottleRequestState | null> {
    const states = await getEndpointStates();
    const endpoint = getCurrentAuthEndpointContext();

    return states.get(endpoint) ?? null;
  },

  async set(value: AuthThrottleRequestState | null): Promise<void> {
    const states = await getEndpointStates();
    const endpoint = getCurrentAuthEndpointContext();

    if (value === null) {
      states.delete(endpoint);
      return;
    }

    states.set(endpoint, value);
  },
};
