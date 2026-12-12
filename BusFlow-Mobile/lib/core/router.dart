import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../features/auth/auth_provider.dart';
import '../features/auth/login_screen.dart';
import '../features/driver/assigned_trips_screen.dart';
import '../features/driver/manifest_screen.dart';
import '../features/driver/qr_scanner_screen.dart';
import '../features/passenger/my_tickets_screen.dart';
import '../features/passenger/notifications_screen.dart';
import '../features/passenger/passenger_repository.dart';
import '../features/passenger/ticket_qr_screen.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(authProvider);

  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      if (auth.loading) return null;
      final isLogin = state.matchedLocation == '/login';
      if (!auth.isAuthenticated) {
        return isLogin ? null : '/login';
      }
      if (isLogin) {
        return auth.user!.isDriver ? '/driver/trips' : '/passenger/tickets';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => const LoginScreen(),
      ),
      GoRoute(
        path: '/driver/trips',
        builder: (_, __) => const AssignedTripsScreen(),
      ),
      GoRoute(
        path: '/driver/trips/:id/manifest',
        builder: (_, state) =>
            ManifestScreen(maChuyen: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/driver/trips/:id/scan',
        builder: (_, state) =>
            QrScannerScreen(maChuyen: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/passenger/tickets',
        builder: (_, __) => const MyTicketsScreen(),
      ),
      GoRoute(
        path: '/passenger/tickets/:id',
        builder: (_, state) => TicketQrScreen(
          ticket: state.extra as TicketDto,
        ),
      ),
      GoRoute(
        path: '/passenger/notifications',
        builder: (_, __) => const NotificationsScreen(),
      ),
    ],
  );
});
