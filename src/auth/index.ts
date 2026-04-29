/**
 * QodeIA Unified Authentication System
 * Sistema de autenticación centralizado para el ecosistema QodeIA
 */

import { createClient, SupabaseClient, User, Session, AuthChangeEvent } from '@supabase/supabase-js';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface QodeIAUser extends User {
  plan: 'free' | 'pro' | 'enterprise';
  organization_id?: string;
  display_name?: string;
  avatar_url?: string;
  preferences: {
    theme: 'light' | 'dark' | 'system';
    language: string;
    editor_config?: EditorPreferences;
  };
}

export interface EditorPreferences {
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: 'on' | 'off' | 'wordWrapColumn';
  minimap: boolean;
  theme: string;
}

export interface AuthState {
  user: QodeIAUser | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

export interface SignInCredentials {
  email: string;
  password: string;
}

export interface SignUpData extends SignInCredentials {
  displayName: string;
  organizationName?: string;
}

// ============================================================================
// AUTH SERVICE CLASS
// ============================================================================

export class QodeIAAuthService {
  private supabase: SupabaseClient;
  private static instance: QodeIAAuthService;

  private constructor() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

    this.supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  /**
   * Singleton pattern for consistent auth instance
   */
  public static getInstance(): QodeIAAuthService {
    if (!QodeIAAuthService.instance) {
      QodeIAAuthService.instance = new QodeIAAuthService();
    }
    return QodeIAAuthService.instance;
  }

  /**
   * Get the Supabase client instance
   */
  public getClient(): SupabaseClient {
    return this.supabase;
  }

  /**
   * Sign in with email and password
   */
  async signIn(credentials: SignInCredentials): Promise<{ user: QodeIAUser; session: Session }> {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }

    if (!data.user || !data.session) {
      throw new AuthError('No se pudo obtener la sesión', 500);
    }

    // Enrich user with QodeIA-specific data
    const enrichedUser = await this.enrichUser(data.user.id, data.user, data.session);

    return {
      user: enrichedUser,
      session: data.session,
    };
  }

  /**
   * Sign up new user
   */
  async signUp(data: SignUpData): Promise<{ user: QodeIAUser; session: Session }> {
    const { data: authData, error: authError } = await this.supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          display_name: data.displayName,
        },
      },
    });

    if (authError) {
      throw new AuthError(authError.message, authError.status || 500);
    }

    if (!authData.user || !authData.session) {
      throw new AuthError('No se pudo crear el usuario', 500);
    }

    // Create organization if provided
    let organizationId: string | undefined;
    if (data.organizationName) {
      organizationId = await this.createOrganization(data.organizationName, authData.user.id);
    }

    // Create user profile
    await this.createUserProfile(authData.user.id, {
      display_name: data.displayName,
      organization_id: organizationId,
    });

    const enrichedUser = await this.enrichUser(authData.user.id, authData.user, authData.session);

    return {
      user: enrichedUser,
      session: authData.session,
    };
  }

  /**
   * Sign in with GitHub OAuth
   */
  async signInWithGitHub(): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        scopes: 'repo read:user workflow',
        queryParams: {
          prompt: 'consent',
        },
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }
  }

  /**
   * Sign in with Google OAuth
   */
  async signInWithGoogle(): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes: 'email profile',
        queryParams: {
          prompt: 'consent',
        },
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }
  }

  /**
   * Sign out current user
   */
  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }
  }

  /**
   * Get current session
   */
  async getSession(): Promise<Session | null> {
    const { data: { session } } = await this.supabase.auth.getSession();
    return session;
  }

  /**
   * Get current user with enriched data
   */
  async getUser(): Promise<QodeIAUser | null> {
    const { data: { session } } = await this.supabase.auth.getSession();

    if (!session) {
      return null;
    }

    const { data: { user }, error } = await this.supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return this.enrichUser(user.id, user, session);
  }

  /**
   * Subscribe to auth state changes
   */
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): () => void {
    const { data: { subscription } } = this.supabase.auth.onAuthStateChange(callback);
    return () => subscription.unsubscribe();
  }

  /**
   * Update user profile
   */
  async updateProfile(updates: Partial<QodeIAUser>): Promise<QodeIAUser> {
    const { data: { user }, error: userError } = await this.supabase.auth.getUser();

    if (userError || !user) {
      throw new AuthError('Usuario no autenticado', 401);
    }

    // Update user metadata
    const { error: updateError } = await this.supabase.auth.updateUser({
      data: {
        display_name: updates.display_name,
        avatar_url: updates.avatar_url,
      },
    });

    if (updateError) {
      throw new AuthError(updateError.message, 500);
    }

    // Update profile in database
    const { error: profileError } = await this.supabase
      .from('user_profiles')
      .update({
        display_name: updates.display_name,
        avatar_url: updates.avatar_url,
        preferences: updates.preferences,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (profileError) {
      throw new AuthError(profileError.message, 500);
    }

    const session = await this.getSession();
    return this.enrichUser(user.id, user, session!);
  }

  /**
   * Switch organization
   */
  async switchOrganization(organizationId: string): Promise<void> {
    const { data: { user }, error } = await this.supabase.auth.getUser();

    if (error || !user) {
      throw new AuthError('Usuario no autenticado', 401);
    }

    // Verify user belongs to organization
    const { data: profile } = await this.supabase
      .from('user_profiles')
      .select('organization_id')
      .eq('id', user.id)
      .single();

    if (!profile || profile.organization_id !== organizationId) {
      throw new AuthError('No tienes acceso a esta organización', 403);
    }

    const { error: updateError } = await this.supabase.auth.updateUser({
      data: { current_organization: organizationId },
    });

    if (updateError) {
      throw new AuthError(updateError.message, 500);
    }
  }

  /**
   * Reset password
   */
  async resetPassword(email: string): Promise<void> {
    const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }
  }

  /**
   * Update password
   */
  async updatePassword(newPassword: string): Promise<void> {
    const { error } = await this.supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new AuthError(error.message, error.status || 500);
    }
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private async enrichUser(userId: string, authUser: User, session: Session): Promise<QodeIAUser> {
    const { data: profile } = await this.supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();

    return {
      ...authUser,
      plan: profile?.plan || 'free',
      organization_id: profile?.organization_id,
      display_name: profile?.display_name || authUser.user_metadata?.display_name,
      avatar_url: profile?.avatar_url || authUser.user_metadata?.avatar_url,
      preferences: profile?.preferences || {
        theme: 'system',
        language: 'es',
      },
    } as QodeIAUser;
  }

  private async createOrganization(name: string, ownerId: string): Promise<string> {
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

    const { data, error } = await this.supabase
      .from('organizations')
      .insert({
        name,
        slug,
        owner_id: ownerId,
        plan: 'free',
      })
      .select('id')
      .single();

    if (error) {
      console.error('Error creating organization:', error);
      throw new AuthError('Error al crear la organización', 500);
    }

    return data.id;
  }

  private async createUserProfile(userId: string, data: { display_name?: string; organization_id?: string }): Promise<void> {
    const { error } = await this.supabase.from('user_profiles').insert({
      id: userId,
      display_name: data.display_name,
      organization_id: data.organization_id,
      plan: 'free',
      preferences: {
        theme: 'system',
        language: 'es',
      },
    });

    if (error) {
      console.error('Error creating user profile:', error);
      throw new AuthError('Error al crear el perfil de usuario', 500);
    }
  }
}

// ============================================================================
// CUSTOM ERROR CLASS
// ============================================================================

export class AuthError extends Error {
  constructor(message: string, public status: number = 500) {
    super(message);
    this.name = 'AuthError';
  }
}

// ============================================================================
// REACT HOOKS
// ============================================================================

export function createAuthContext() {
  const authService = QodeIAAuthService.getInstance();

  return {
    service: authService,

    async signIn(credentials: SignInCredentials) {
      return authService.signIn(credentials);
    },

    async signUp(data: SignUpData) {
      return authService.signUp(data);
    },

    async signOut() {
      return authService.signOut();
    },

    async getSession() {
      return authService.getSession();
    },

    async getUser() {
      return authService.getUser();
    },

    onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
      return authService.onAuthStateChange(callback);
    },
  };
}

// ============================================================================
// EXPORTS
// ============================================================================

export const auth = QodeIAAuthService.getInstance();
export default QodeIAAuthService;
