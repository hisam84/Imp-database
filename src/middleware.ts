import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySessionToken } from '@/lib/sessionToken';

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  
  // Define paths that don't require session cookie authentication
  // (Cron jobs and ADN SMS webhook callback handle their own authorization or must be publicly callable)
  const isPublicPath =
    path === '/login' ||
    path.startsWith('/api/auth') ||
    path.startsWith('/api/cron') ||
    path.startsWith('/api/sms/callback') ||
    path.startsWith('/api/v1/');
  
  // We don't want to block static files, PWA manifests, images, or Next.js internals
  const isStaticPath =
    path.startsWith('/_next') ||
    path === '/favicon.ico' ||
    path === '/pad.png' ||
    path === '/manifest.json' ||
    path === '/sw.js' ||
    path.endsWith('.ico') ||
    path.endsWith('.png') ||
    path.endsWith('.svg') ||
    path.endsWith('.jpg') ||
    path.endsWith('.jpeg') ||
    path.endsWith('.webp') ||
    path.endsWith('.webmanifest');

  if (isPublicPath || isStaticPath) {
    return NextResponse.next();
  }

  // Verify signed session cookie
  const rawToken = request.cookies.get('site-auth')?.value;
  const session = await verifySessionToken(rawToken);

  if (!session) {
    // For API requests, never redirect to HTML login page as that breaks JSON clients
    if (path.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Please login again.' },
        { status: 401 }
      );
    }

    // Redirect to login if not authenticated
    return NextResponse.redirect(new URL('/database/login', request.url));
  }

  // Enforce SUPER_ADMIN role for ERP management endpoints and UI
  if (
    (path.startsWith('/api/erp') || path.startsWith('/erp-integration')) &&
    session.role !== 'SUPER_ADMIN'
  ) {
    if (path.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Forbidden. Super Admin privileges required.' },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL('/database/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public static files (.svg, .png, .ico, manifest, sw.js, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)',
  ],
};
