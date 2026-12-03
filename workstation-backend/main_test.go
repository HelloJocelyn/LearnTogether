package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealth(t *testing.T) {
	response := httptest.NewRecorder()
	newHandler().ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/workstation/health", nil))
	if response.Code != http.StatusOK || response.Body.String() != `{"ok":true}` {
		t.Fatalf("unexpected health response: %d %s", response.Code, response.Body)
	}
}
