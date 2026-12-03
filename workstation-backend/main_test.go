package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func request(handler http.Handler, method, path, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, r)
	return response
}

func TestProjectUpdatePersistsAcrossRestarts(t *testing.T) {
	path := filepath.Join(t.TempDir(), "test.sqlite")
	db, err := openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	handler := serve(db)
	const projects = "/api/workstation/projects"
	update := request(handler, http.MethodPut, projects+"/auth",
		`{"status":"building","next":"Check both clients","repo":"https://github.com/HelloJocelyn/auth-center"}`)
	if update.Code != http.StatusOK {
		t.Fatalf("PUT failed: %d %s", update.Code, update.Body)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}

	db, err = openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	list := request(serve(db), http.MethodGet, projects, "")
	var items []project
	if list.Code != http.StatusOK {
		t.Fatalf("GET failed: %d %s", list.Code, list.Body)
	}
	if err := json.Unmarshal(list.Body.Bytes(), &items); err != nil {
		t.Fatal(err)
	}
	if len(items) != 4 || items[3].ID != "auth" || items[3].Status != "building" ||
		items[3].Next != "Check both clients" || items[3].Repo != "https://github.com/HelloJocelyn/auth-center" {
		t.Fatalf("unexpected saved projects: %+v", items)
	}
}

func TestRejectsInvalidProjectUpdates(t *testing.T) {
	db, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	handler := serve(db)
	for _, body := range []string{
		`{"status":"invalid","next":"","repo":""}`,
		`{"status":"planned","next":"","repo":"javascript:alert(1)"}`,
		`{"status":"planned","next":"","repo":"https://github.com/foo/.."}`,
		`{"status":"planned","next":"","repo":""}{}`,
	} {
		got := request(handler, http.MethodPut, "/api/workstation/projects/auth", body)
		if got.Code != http.StatusBadRequest {
			t.Fatalf("invalid input got %d: %s", got.Code, body)
		}
	}
}
