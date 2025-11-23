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
 * fetch(url, { headers: getHeaders(config), credentials: 'omit' })
 */
export const getHeaders = (config: RuntimeConfig) => {
    return {
        'Content-Type': 'application/json',
        ...(config.NEXT_PUBLIC_API_KEY && { 'x-api-key': config.NEXT_PUBLIC_API_KEY }),
    }
}

/**
 * Get fetch options for API requests, including headers and credential handling.
 *
 * IMPORTANT: Sets credentials: 'omit' to prevent browser from sending Basic Auth
 * credentials cached from /ui path to API endpoints at /.
 *
 * @param {RuntimeConfig} config - Runtime config from useRuntimeConfig() hook
 * @returns {RequestInit} Fetch options object
 *
 * @example
 * // In client components:
 * const config = useRuntimeConfig()
 * fetch(url, getFetchOptions(config))
 */
export const getFetchOptions = (config: RuntimeConfig): RequestInit => {
    return {
        headers: getHeaders(config),
        credentials: 'omit', // Never send cookies or Basic Auth to API
    }
}
