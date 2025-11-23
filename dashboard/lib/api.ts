import { type RuntimeConfig } from './runtime-config'

/**
 * Get HTTP headers for API requests, including authentication if configured.
 *
 * @param {RuntimeConfig} config - Runtime config from useRuntimeConfig() hook
 * @returns {Object} Headers object with Content-Type and optional x-api-key
 *
 * @example
 * // In client components:
 * const config = useRuntimeConfig()
 * fetch(url, { headers: getHeaders(config) })
 */
export const getHeaders = (config: RuntimeConfig) => {
    return {
        'Content-Type': 'application/json',
        ...(config.NEXT_PUBLIC_API_KEY && { 'x-api-key': config.NEXT_PUBLIC_API_KEY }),
    }
}
