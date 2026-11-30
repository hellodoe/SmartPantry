/**
 * The web app's only way to data (NFR6): `fetch` against our own `/api`. Holds the
 * session tokens in localStorage (when available) and refreshes an expired access
 * token once before giving up and signing the user out.
 */
import type { Plan, PlanId } from '../../shared/domain.ts';
import type {
  AddMissingInput,
  FoodItemCreateInput,
  FoodItemUpdateInput,
  MealRequestInput,
  ShoppingItemCreateInput,
  ShoppingItemPatchInput,
} from '../../shared/schemas.ts';
import type {
  FoodItem,
  MealSuggestion,
  Receipt,
  ReceiptLine,
  Session,
  ShoppingItemView,
  ShoppingList,
  ShoppingListView,
} from '../../shared/types.ts';
import { t } from './i18n.ts';

const SESSION_KEY = 'smart-pantry.session';
export const LOGOUT_EVENT = 'smart-pantry:logout';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface UseSoonItem extends FoodItem {
  urgency: 'expired' | 'urgent' | 'soon';
}

export interface PlanEntry {
  id: PlanId;
  priceMonthlyEur: number;
  priceYearlyEur: number | null;
}

function loadSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable (private mode): the session lives only in memory for this tab.
  }
  memorySession = session;
}

let memorySession: Session | null = null;
const currentSession = (): Session | null => memorySession ?? loadSession();

async function send(method: string, path: string, body: unknown, session: Session | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (session) headers.authorization = `Bearer ${session.accessToken}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  try {
    return await fetch(`/api${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, t('errors.network'));
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    const data = (await response.json()) as { error?: string; fields?: Record<string, string>; requestId?: string };
    return new ApiError(response.status, data.error ?? t('errors.generic'), data.fields ?? {}, data.requestId);
  } catch {
    return new ApiError(response.status, t('errors.generic'));
  }
}

async function tryRefresh(session: Session): Promise<Session | null> {
  const response = await send('POST', '/auth/refresh', { refreshToken: session.refreshToken }, null);
  if (!response.ok) return null;
  const next = (await response.json()) as Session;
  saveSession(next);
  return next;
}

function signOutLocally(): void {
  saveSession(null);
  window.dispatchEvent(new Event(LOGOUT_EVENT));
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let session = currentSession();
  let response = await send(method, path, body, session);
  if (response.status === 401 && session) {
    session = await tryRefresh(session);
    if (!session) {
      signOutLocally();
      throw await toError(response);
    }
    response = await send(method, path, body, session);
  }
  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  isLoggedIn(): boolean {
    return currentSession() !== null;
  },
  async login(email: string, password: string): Promise<void> {
    const response = await send('POST', '/auth/login', { email, password }, null);
    if (!response.ok) throw await toError(response);
    saveSession((await response.json()) as Session);
  },
  async logout(): Promise<void> {
    try {
      await request<void>('POST', '/auth/logout');
    } finally {
      signOutLocally();
    }
  },

  listItems: (filter: { category?: string; location?: string } = {}) => {
    const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => Boolean(value)) as [string, string][]);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<FoodItem[]>('GET', `/items${suffix}`);
  },
  addItem: (input: FoodItemCreateInput) => request<FoodItem>('POST', '/items', input),
  updateItem: (id: string, input: FoodItemUpdateInput) => request<FoodItem>('PATCH', `/items/${id}`, input),
  deleteItem: (id: string) => request<void>('DELETE', `/items/${id}`),
  consumeItem: (id: string) => request<FoodItem>('POST', `/items/${id}/consume`),
  useItem: (id: string, quantity: number) => request<FoodItem>('POST', `/items/${id}/use`, { quantity }),
  discardItem: (id: string) => request<FoodItem>('POST', `/items/${id}/discard`),
  useSoon: () => request<UseSoonItem[]>('GET', '/items/use-soon'),

  uploadReceipt: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<Receipt>('POST', '/receipts', form);
  },
  getReceipt: (id: string) => request<{ receipt: Receipt; lines: ReceiptLine[] }>('GET', `/receipts/${id}`),
  confirmReceipt: (id: string, lines: FoodItemCreateInput[]) => request<FoodItem[]>('POST', `/receipts/${id}/confirm`, { lines }),
  discardReceipt: (id: string) => request<Receipt>('POST', `/receipts/${id}/discard`),

  requestMeals: (input: MealRequestInput) => request<MealSuggestion>('POST', '/meals', input),
  getMeal: (id: string) => request<MealSuggestion>('GET', `/meals/${id}`),
  cookMeal: (id: string) => request<void>('POST', `/meals/${id}/cook`),
  addMissing: (id: string, input: AddMissingInput) =>
    request<{ list: ShoppingList; added: ShoppingItemView[] }>('POST', `/meals/${id}/add-missing`, input),

  lists: () => request<ShoppingList[]>('GET', '/lists'),
  createList: (name: string) => request<ShoppingList>('POST', '/lists', { name }),
  getList: (id: string) => request<ShoppingListView>('GET', `/lists/${id}`),
  addListItem: (listId: string, input: ShoppingItemCreateInput) => request<ShoppingItemView>('POST', `/lists/${listId}/items`, input),
  updateListItem: (listId: string, itemId: string, patch: ShoppingItemPatchInput) =>
    request<ShoppingItemView>('PATCH', `/lists/${listId}/items/${itemId}`, patch),
  removeListItem: (listId: string, itemId: string) => request<void>('DELETE', `/lists/${listId}/items/${itemId}`),

  plans: () => request<PlanEntry[]>('GET', '/plans'),
  registerIntent: (plan: Plan) => request<{ recorded: boolean }>('POST', `/plans/${plan}/intent`),

  async deleteAccount(confirmation: string): Promise<void> {
    await request<void>('DELETE', '/account', { confirmation });
    signOutLocally();
  },
};
