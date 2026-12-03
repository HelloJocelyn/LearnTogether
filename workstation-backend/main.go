package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log"
	"mime"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	_ "modernc.org/sqlite"
)

type projectDetails struct {
	Status string `json:"status"`
	Next   string `json:"next"`
	Repo   string `json:"repo"`
}

type project struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	projectDetails
}

var (
	statuses = []string{"planned", "design", "building", "live", "paused"}
	repoPath = regexp.MustCompile(`^/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+/?$`)

	initialProjects = []project{
		{ID: "personal", Title: "个人站", projectDetails: projectDetails{"design", "接入一个真实的 Notion 主题。", "https://github.com/HelloJocelyn/LearnTogether"}},
		{ID: "video", Title: "视频播放", projectDetails: projectDetails{"building", "跑通上传、草稿、发布和播放。", "https://github.com/HelloJocelyn/video-player"}},
		{ID: "games", Title: "小游戏", projectDetails: projectDetails{"building", "继续完善云影修仙网页版。", "https://github.com/HelloJocelyn/mini-games"}},
		{ID: "auth", Title: "认证中心", projectDetails: projectDetails{"planned", "用两个测试应用验证统一登录。", "https://github.com/HelloJocelyn/auth-center"}},
	}
)

func openStore(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := initStore(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func initStore(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS projects (
		id TEXT PRIMARY KEY, position INTEGER NOT NULL, title TEXT NOT NULL,
		status TEXT NOT NULL, next TEXT NOT NULL, repo TEXT NOT NULL
	)`); err != nil {
		return err
	}
	for position, p := range initialProjects {
		if _, err := tx.Exec(`INSERT INTO projects (id, position, title, status, next, repo)
			VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
			p.ID, position, p.Title, p.Status, p.Next, p.Repo); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func writeJSON(w http.ResponseWriter, code int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Print("write response: ", err)
	}
}

func fail(w http.ResponseWriter, code int, message string) {
	writeJSON(w, code, map[string]string{"error": message})
}

func storeFailure(w http.ResponseWriter, err error) {
	log.Print("workstation store: ", err)
	fail(w, http.StatusInternalServerError, "Could not access the project store.")
}

func serve(db *sql.DB) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/workstation/health", func(w http.ResponseWriter, r *http.Request) {
		if err := db.PingContext(r.Context()); err != nil {
			storeFailure(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/workstation/projects", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.QueryContext(r.Context(), "SELECT id, title, status, next, repo FROM projects ORDER BY position")
		if err != nil {
			storeFailure(w, err)
			return
		}
		defer rows.Close()
		projects := make([]project, 0, len(initialProjects))
		for rows.Next() {
			var p project
			if err := rows.Scan(&p.ID, &p.Title, &p.Status, &p.Next, &p.Repo); err != nil {
				storeFailure(w, err)
				return
			}
			projects = append(projects, p)
		}
		if err := rows.Err(); err != nil {
			storeFailure(w, err)
			return
		}
		writeJSON(w, http.StatusOK, projects)
	})
	mux.HandleFunc("PUT /api/workstation/projects/{id}", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			fail(w, http.StatusForbidden, "Cross-site updates are not allowed.")
			return
		}
		mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if mediaType != "application/json" {
			fail(w, http.StatusUnsupportedMediaType, "Expected application/json.")
			return
		}
		body := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		body.DisallowUnknownFields()
		var input projectDetails
		if err := body.Decode(&input); err != nil || body.Decode(new(any)) != io.EOF {
			fail(w, http.StatusBadRequest, "Invalid project data.")
			return
		}
		input.Next = strings.TrimSpace(input.Next)
		input.Repo = strings.TrimSpace(input.Repo)
		if !slices.Contains(statuses, input.Status) || utf8.RuneCountInString(input.Next) > 160 || !validRepo(input.Repo) {
			fail(w, http.StatusBadRequest, "Check the status, next step and GitHub repository URL.")
			return
		}
		p := project{ID: r.PathValue("id"), projectDetails: input}
		err := db.QueryRowContext(r.Context(), `UPDATE projects SET status=?, next=?, repo=?
			WHERE id=? RETURNING title`, input.Status, input.Next, input.Repo, p.ID).Scan(&p.Title)
		if errors.Is(err, sql.ErrNoRows) {
			fail(w, http.StatusNotFound, "Project not found.")
			return
		}
		if err != nil {
			storeFailure(w, err)
			return
		}
		writeJSON(w, http.StatusOK, p)
	})
	return mux
}

func validRepo(raw string) bool {
	if raw == "" {
		return true
	}
	u, err := url.Parse(raw)
	if err != nil || len(raw) > 200 || u.Scheme != "https" || u.Host != "github.com" ||
		u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" {
		return false
	}
	return repoPath.MatchString(u.EscapedPath()) &&
		!slices.Contains(strings.Split(u.Path, "/"), ".") &&
		!slices.Contains(strings.Split(u.Path, "/"), "..")
}

func main() {
	path := os.Getenv("WORKSTATION_DB_PATH")
	if path == "" {
		path = "workstation.sqlite"
	}
	db, err := openStore(path)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	server := &http.Server{
		Addr: "127.0.0.1:8001", Handler: serve(db),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second,
	}
	log.Print("Workstation API listening at http://", server.Addr)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Print(err)
		os.Exit(1)
	}
}
