import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically inject JWT token into requests
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Redirect to login on token expiration
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // Only redirect if we are not already on the login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  register: async (email: string, password: string, fullName?: string) => {
    const response = await apiClient.post('/auth/register', {
      email,
      password,
      full_name: fullName,
    });
    return response.data;
  },
  login: async (email: string, password: string) => {
    const response = await apiClient.post('/auth/login-json', {
      email,
      password,
    });
    // Saves token
    if (response.data.access_token) {
      localStorage.setItem('token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify({ email }));
    }
    return response.data;
  },
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  },
  getCurrentUser: () => {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },
  isAuthenticated: () => {
    return !!localStorage.getItem('token');
  }
};

export const reposAPI = {
  clone: async (cloneUrl: string, name?: string, branch?: string) => {
    const response = await apiClient.post('/repos/clone', {
      name,
      clone_url: cloneUrl,
      branch: branch || 'main',
    });
    return response.data;
  },
  list: async () => {
    const response = await apiClient.get('/repos');
    return response.data;
  },
  get: async (repoId: number) => {
    const response = await apiClient.get(`/repos/${repoId}`);
    return response.data;
  },
  delete: async (repoId: number) => {
    const response = await apiClient.delete(`/repos/${repoId}`);
    return response.data;
  },
  getTree: async (repoId: number) => {
    const response = await apiClient.get(`/repos/${repoId}/tree`);
    return response.data;
  },
  getFile: async (repoId: number, filePath: string) => {
    const response = await apiClient.get(`/repos/${repoId}/file`, {
      params: { file_path: filePath }
    });
    return response.data;
  }
};

export const chatAPI = {
  createSession: async (repositoryId: number) => {
    const response = await apiClient.post('/chat/sessions', {
      repository_id: repositoryId,
    });
    return response.data;
  },
  listSessions: async () => {
    const response = await apiClient.get('/chat/sessions');
    return response.data;
  },
  getSession: async (sessionId: string) => {
    const response = await apiClient.get(`/chat/sessions/${sessionId}`);
    return response.data;
  },
  sendMessage: async (sessionId: string, content: string) => {
    const response = await apiClient.post(`/chat/sessions/${sessionId}/message`, {
      content,
    });
    return response.data;
  },
  deleteSession: async (sessionId: string) => {
    const response = await apiClient.delete(`/chat/sessions/${sessionId}`);
    return response.data;
  }
};

export const reviewAPI = {
  analyze: async (repositoryId: number, filePath: string, forceRefresh: boolean = false) => {
    const response = await apiClient.post('/reviews/analyze', null, {
      params: {
        repository_id: repositoryId,
        file_path: filePath,
        force_refresh: forceRefresh
      }
    });
    return response.data;
  },
  listForRepo: async (repoId: number) => {
    const response = await apiClient.get(`/reviews/repo/${repoId}`);
    return response.data;
  }
};

export const docsAPI = {
  explain: async (repositoryId: number, filePath: string, forceRefresh: boolean = false) => {
    const response = await apiClient.post('/docs/explain', null, {
      params: {
        repository_id: repositoryId,
        file_path: filePath,
        force_refresh: forceRefresh
      }
    });
    return response.data;
  },
  listForRepo: async (repoId: number) => {
    const response = await apiClient.get(`/docs/repo/${repoId}`);
    return response.data;
  }
};

export default apiClient;
