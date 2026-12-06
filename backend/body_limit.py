"""ASGI middleware that rejects oversized request bodies before they are read into memory."""
import json
from typing import Dict


class _BodyTooLarge(Exception):
    pass


class BodySizeLimitMiddleware:
    def __init__(self, app, default_limit: int, path_limits: Dict[str, int] = None):
        self.app = app
        self.default_limit = default_limit
        self.path_limits = path_limits or {}

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS"):
            await self.app(scope, receive, send)
            return

        limit = self.path_limits.get(scope["path"], self.default_limit)

        declared = dict(scope["headers"]).get(b"content-length")
        if declared is not None:
            try:
                if int(declared) > limit:
                    await self._reject(send, limit)
                    return
            except ValueError:
                await self._reject(send, limit, status=400, message="Invalid Content-Length header")
                return

        received = 0
        too_large = False

        async def limited_receive():
            nonlocal received, too_large
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:  # chunked uploads have no Content-Length to check up front
                    too_large = True
                    raise _BodyTooLarge()
            return message

        async def guarded_send(message):
            # Frameworks turn a failed body read into their own 400; drop it and answer 413 instead
            if not too_large:
                await send(message)

        try:
            await self.app(scope, limited_receive, guarded_send)
        except _BodyTooLarge:
            pass
        if too_large:
            await self._reject(send, limit)

    @staticmethod
    async def _reject(send, limit: int, status: int = 413, message: str = None):
        detail = message or f"Request is too large (maximum {limit // (1024 * 1024) or 1} MB)"
        body = json.dumps({"detail": detail}).encode()
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
        })
        await send({"type": "http.response.body", "body": body})
