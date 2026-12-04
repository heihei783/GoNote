package middleware

import (
	"context"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type ipLimiter struct {
	requests map[string][]time.Time
	mu       sync.Mutex
	limit    int
	window   time.Duration
}

func newIPLimiter(ctx context.Context, limit int, window time.Duration) *ipLimiter {
	limiter := &ipLimiter{
		requests: make(map[string][]time.Time),
		limit:    limit,
		window:   window,
	}
	go limiter.cleanup(ctx)
	return limiter
}

func (l *ipLimiter) isAllowed(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	windowStart := now.Add(-l.window)

	existing := l.requests[ip]
	cut := 0
	for cut < len(existing) && !existing[cut].After(windowStart) {
		cut++
	}
	if cut > 0 {
		existing = existing[cut:]
	}

	if len(existing) >= l.limit {
		l.requests[ip] = existing
		return false
	}

	l.requests[ip] = append(existing, now)
	return true
}

func (l *ipLimiter) cleanup(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			l.mu.Lock()
			windowStart := time.Now().Add(-l.window)
			for ip, times := range l.requests {
				cut := 0
				for cut < len(times) && !times[cut].After(windowStart) {
					cut++
				}
				if cut >= len(times) {
					delete(l.requests, ip)
				} else if cut > 0 {
					// Copy to release old backing array memory
					trimmed := make([]time.Time, len(times)-cut)
					copy(trimmed, times[cut:])
					l.requests[ip] = trimmed
				}
			}
			l.mu.Unlock()
		}
	}
}

// RateLimitMiddleware limits requests per client IP and stops its cleanup goroutine when ctx is cancelled.
func RateLimitMiddleware(ctx context.Context, requestsPerMinute int) gin.HandlerFunc {
	limiter := newIPLimiter(ctx, requestsPerMinute, time.Minute)

	return func(c *gin.Context) {
		if !limiter.isAllowed(c.ClientIP()) {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "Too many requests. Please try again later."})
			return
		}
		c.Next()
	}
}
