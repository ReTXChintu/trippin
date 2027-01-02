import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'config.dart';

class TokenStorage {
  TokenStorage([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _storage;
  static const _key = 'access_token';
  static const _idTokenKey = 'id_token';

  /// Trippin's own token, sent with every API request.
  Future<String?> read() => _read(_key);
  Future<void> write(String token) => _storage.write(key: _key, value: token);

  /// The identity server's ID token from the last sign-in — only used to end that session on sign-out.
  Future<String?> readIdToken() => _read(_idTokenKey);
  Future<void> writeIdToken(String token) => _storage.write(key: _idTokenKey, value: token);

  /// Null too when the phone can't open what it kept, or doesn't answer: Android can bring the
  /// encrypted file back from a backup without the key that opens it. That means signing in again,
  /// never an app that doesn't open.
  Future<String?> _read(String key) async {
    try {
      return await _storage.read(key: key).timeout(const Duration(seconds: 5));
    } catch (_) {
      return null;
    }
  }

  Future<void> clear() async {
    await _storage.delete(key: _key);
    await _storage.delete(key: _idTokenKey);
  }
}

class ApiException implements Exception {
  ApiException(this.message, {this.unauthorized = false, this.offline = false});
  final String message;
  final bool unauthorized;
  final bool offline;
  @override
  String toString() => message;
}

/// Talks to the Trippin API with the saved sign-in token, and turns failures into readable errors.
class ApiClient {
  ApiClient(this.tokens) {
    dio = Dio(BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 90),
      headers: {'Content-Type': 'application/json'},
      validateStatus: (_) => true,
    ));
    dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) async {
      final token = await tokens.read();
      if (token != null && token.isNotEmpty) options.headers['Authorization'] = 'Bearer $token';
      handler.next(options);
    }));
  }

  final TokenStorage tokens;
  late final Dio dio;

  Future<Map<String, dynamic>> request(String method, String path, {Object? body, Map<String, dynamic>? query}) async =>
      (await _send(method, path, body: body, query: query)).data;

  /// Like [post], with what the server says about it ("Best order found: 24 min less driving.").
  Future<({Map<String, dynamic> data, String? message})> postFull(String path, {Object? body}) => _send('POST', path, body: body);

  /// A file, such as a place's photo; null when the server has none to give.
  Future<Uint8List?> bytes(String path, {Map<String, dynamic>? query}) async {
    try {
      final res = await dio.get<List<int>>(path, queryParameters: query, options: Options(responseType: ResponseType.bytes));
      return res.statusCode == 200 && res.data != null && res.data!.isNotEmpty ? Uint8List.fromList(res.data!) : null;
    } on DioException {
      return null;
    }
  }

  Future<({Map<String, dynamic> data, String? message})> _send(String method, String path, {Object? body, Map<String, dynamic>? query}) async {
    Response<dynamic> res;
    try {
      res = await dio.request<dynamic>(path, data: body, queryParameters: query, options: Options(method: method));
    } on DioException catch (e) {
      final offline = e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.unknown;
      throw ApiException(offline ? "Can't reach Trippin — check your connection." : 'The request timed out. Try again.', offline: true);
    }
    final data = res.data is Map ? (res.data as Map).cast<String, dynamic>() : <String, dynamic>{};
    if (res.statusCode == 401) {
      throw ApiException(data['error']?.toString() ?? 'Please sign in again.', unauthorized: true);
    }
    if ((res.statusCode ?? 500) >= 400 || data['success'] == false) {
      throw ApiException(data['error']?.toString() ?? 'Something went wrong (${res.statusCode}).');
    }
    final payload = data['data'];
    return (data: payload is Map ? payload.cast<String, dynamic>() : <String, dynamic>{}, message: data['message']?.toString());
  }

  Future<Map<String, dynamic>> get(String path, {Map<String, dynamic>? query}) => request('GET', path, query: query);
  Future<Map<String, dynamic>> post(String path, {Object? body}) => request('POST', path, body: body);
  Future<Map<String, dynamic>> put(String path, {Object? body}) => request('PUT', path, body: body);
  Future<Map<String, dynamic>> patch(String path, {Object? body}) => request('PATCH', path, body: body);
  Future<Map<String, dynamic>> delete(String path, {Object? body}) => request('DELETE', path, body: body);
}
