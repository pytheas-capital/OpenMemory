import { NextResponse } from 'next/server';

/**
 * Health check endpoint for Kubernetes probes
 * Returns 200 OK if the application is running
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'openmemory-dashboard'
    },
    { status: 200 }
  );
}
