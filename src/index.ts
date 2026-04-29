/**
 * QodeIA Shared Package
 * Paquete compartido para el ecosistema QodeIA
 *
 * Este paquete contiene todos los componentes compartidos entre:
 * - Plataforma-qd (Howard OS)
 * - Mi-agente-QodeIA-
 * - Web-QodeIA-
 */

// =============================================================================
// AUTH MODULE
// =============================================================================

export {
  QodeIAAuthService,
  QodeIAUser,
  auth,
  createAuthContext,
  type AuthState,
  type SignInCredentials,
  type SignUpData,
  type EditorPreferences,
} from './auth';

export { AuthError } from './auth';

// =============================================================================
// DESIGN SYSTEM MODULE
// =============================================================================

export {
  qodeiaTheme,
  designSystem,
  createButtonStyles,
  createCardStyles,
  createInputStyles,
  type Theme,
  type BaseProps,
  type VariantProps,
  type ButtonProps,
  type CardProps,
  type InputProps,
} from './design-system';

export { cn, getColorClass } from './design-system';

// =============================================================================
// API CLIENT MODULE
// =============================================================================

export {
  QodeIAClient,
  createQodeIAClient,
  type Project,
  type Conversation,
  type Message,
  type AgentTask,
  type UserProfile,
  type Organization,
  type KnowledgeBaseEntry,
  type UsageLog,
} from './api-client';

export { APIError } from './api-client';

// =============================================================================
// UTILS MODULE
// =============================================================================

export { utils } from './utils';

// =============================================================================
// HOOKS MODULE
// =============================================================================

export {
  hooks,
  useAuth,
  useApiClient,
  useLocalStorage,
  useSessionStorage,
  useMediaQuery,
  useIsMobile,
  useIsTablet,
  useIsDesktop,
  useWindowSize,
  useDebounce,
  useIntersectionObserver,
  usePrevious,
  useToggle,
  useFetch,
  useKeyboardShortcut,
  type UseAuthReturn,
  type UseApiClientReturn,
  type WindowSize,
  type UseFetchReturn,
} from './hooks';

// =============================================================================
// SUPABASE SCHEMA
// =============================================================================

// El schema SQL debe ejecutarse manualmente en el dashboard de Supabase
// Ubicación: ./supabase/unified-schema.sql

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default {
  auth: { QodeIAAuthService, auth },
  design: { qodeiaTheme, designSystem },
  api: { QodeIAClient, createQodeIAClient },
  utils,
  hooks,
};
