type Tokens = { access: string; refresh: string };
type ClientOptions = {
  base: string;
  getTokens: () => Tokens;
  setTokens: (access: string, refresh: string) => void;
  expire: () => void;
  sessionId?: () => number;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export class RequestTimeoutError extends Error {
  constructor(path: string, method: string) {
    super(path === '/auth/register'
      ? 'Chưa nhận được xác nhận tạo tài khoản. Hãy thử đăng nhập bằng email và mật khẩu vừa nhập trước khi đăng ký lại.'
      : path.startsWith('/auth/')
      ? 'Máy chủ chưa phản hồi kịp. Vui lòng thử lại sau; máy chủ có thể đang khởi động.'
      : ['GET', 'HEAD'].includes(method)
        ? 'Tải dữ liệu quá lâu. Vui lòng kiểm tra kết nối và thử lại.'
        : 'Chưa nhận được xác nhận từ máy chủ. Hãy kiểm tra dữ liệu hoặc trạng thái tác vụ trước khi gửi lại để tránh tạo trùng.');
    this.name = 'RequestTimeoutError';
  }
}

export function requestTimeout(path: string, body?: BodyInit | null) {
  if(path.endsWith('/submissions.zip')||/^\/courses\/[^/]+\/copy$/.test(path))return 180_000;
  if (path === '/auth/refresh') return 15_000;
  if (path === '/ai/chat') return 120_000;
  if (body instanceof FormData || /\/preview$/.test(path)) return 90_000;
  return 30_000;
}

export function createHttpClient(settings: ClientOptions) {
  const transport = settings.fetch || fetch;
  let refreshing: Promise<void> | null = null;

  // Include body consumption in the deadline; headers alone do not finish a request.
  async function attempt<T>(path: string, options: RequestInit, read: (response: Response) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const external = options.signal;
    const cancel = () => controller.abort(external?.reason);
    if (external?.aborted) cancel();
    else external?.addEventListener('abort', cancel, { once: true });
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const { access } = settings.getTokens();
    const publicAuth=['/auth/login','/auth/register','/auth/refresh','/auth/forgot-password','/auth/reset-password','/auth/recovery-status'].includes(path.split('?')[0]);
    if(publicAuth)headers.delete('Authorization');else if(access)headers.set('Authorization',`Bearer ${access}`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          let response: Response;
          try { response = await transport(`${settings.base}${path}`, { ...options, headers, signal: controller.signal }); }
          catch (error) {
            if (controller.signal.aborted) throw controller.signal.reason;
            throw new Error('Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
          }
          return read(response);
        })(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            const error = new RequestTimeoutError(path, method);
            reject(error);
            controller.abort(error);
          }, settings.timeoutMs ?? requestTimeout(path, options.body));
        }),
      ]);
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', cancel);
    }
  }

  async function responseError(response: Response): Promise<never> {
    const data = await response.json().catch(() => null);
    const message = data?.error?.message || data?.message || `Yêu cầu thất bại (${response.status}).`;
    throw new Error(Array.isArray(message) ? message.join(' · ') : message);
  }

  async function refreshSession() {
    const token = settings.getTokens().refresh;
    await attempt('/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: token }) }, async response => {
      // A late response must not replace a login or revive a logged-out session.
      if (settings.getTokens().refresh !== token) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại nội dung.');
      if (response.status === 401 || response.status === 403) {
        settings.expire();
        throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }
      if (!response.ok) return responseError(response);
      const data = await response.json();
      if (settings.getTokens().refresh !== token) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại nội dung.');
      if (typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string' || !data.access_token || !data.refresh_token) throw new Error('Phản hồi đăng nhập không hợp lệ. Vui lòng thử lại.');
      settings.setTokens(data.access_token, data.refresh_token);
    });
  }

  async function request<T>(path: string, options: RequestInit, read: (response: Response) => Promise<T>): Promise<T> {
    const originalAccess = settings.getTokens().access;
    const sessionId = settings.sessionId?.();
    const first = await attempt(path, options, async response => {
      if (response.status === 401 && !path.startsWith('/auth/') && settings.getTokens().refresh) {
        await response.body?.cancel();
        return { refresh: true as const };
      }
      if (response.status === 401 && !path.startsWith('/auth/') && sessionId === settings.sessionId?.() && originalAccess === settings.getTokens().access) settings.expire();
      if (!response.ok) return responseError(response);
      return { refresh: false as const, value: await read(response) };
    });
    if (!first.refresh) return first.value;
    if (sessionId !== settings.sessionId?.()) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại nội dung.');
    // Concurrent 401s share one refresh, including responses arriving after rotation.
    if (originalAccess === settings.getTokens().access) {
      if (!refreshing) refreshing = refreshSession().finally(() => { refreshing = null; });
      await refreshing;
    }
    if (sessionId !== settings.sessionId?.()) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại nội dung.');
    options.signal?.throwIfAborted();
    if (!settings.getTokens().access) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    return attempt(path, options, async response => {
      if (response.status === 401 && sessionId === settings.sessionId?.()) settings.expire();
      if (!response.ok) return responseError(response);
      return read(response);
    });
  }

  return {
    json: <T>(path: string, options: RequestInit = {}) => request<T>(path, options, async response => {
      if (response.status === 204) return undefined as T;
      try { return await response.json(); }
      catch (error) { if (error instanceof SyntaxError) throw new Error('Phản hồi máy chủ không hợp lệ. Vui lòng thử lại sau.'); throw error; }
    }),
    blob: (path: string, signal?: AbortSignal, options:RequestInit={}) => request(path, { ...options,signal }, response => response.blob()),
  };
}
