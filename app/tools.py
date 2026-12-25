TOOLS_SCHEMA = [
    {
        "type": "function",
        "function": {
            "name": "search_web",
            "description": "Searches the web using DuckDuckGo for live information (weather, news, facts).",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query to run on the web."
                    }
                },
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "read_emails",
            "description": "Fetches a summary of the user's latest important/unread emails from their inbox.",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {
                        "type": "integer",
                        "description": "Number of emails to fetch (default 5)."
                    }
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_calendar_events",
            "description": "Fetches the user's Google Calendar events for today or upcoming days.",
            "parameters": {
                "type": "object",
                "properties": {
                    "days_ahead": {
                        "type": "integer",
                        "description": "0 for today, 1 for tomorrow, etc. Default 0."
                    }
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "send_email",
            "description": "Sends an email to a specific address using SMTP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "to_address": {
                        "type": "string",
                        "description": "The recipient's email address."
                    },
                    "subject": {
                        "type": "string",
                        "description": "The subject of the email."
                    },
                    "body": {
                        "type": "string",
                        "description": "The body content of the email."
                    }
                },
                "required": ["to_address", "subject", "body"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_calendar_event",
            "description": "Creates a new event in the user's primary Google Calendar.",
            "parameters": {
                "type": "object",
                "properties": {
                    "summary": {
                        "type": "string",
                        "description": "The title or summary of the event."
                    },
                    "start_time_iso": {
                        "type": "string",
                        "description": "The start time in ISO 8601 format (e.g., 2026-07-05T14:30:00Z)."
                    },
                    "duration_mins": {
                        "type": "integer",
                        "description": "The duration of the event in minutes. Defaults to 60."
                    }
                },
                "required": ["summary", "start_time_iso"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_calendar_event",
            "description": "Deletes an event from the user's primary Google Calendar by event ID.",
            "parameters": {
                "type": "object",
                "properties": {
                    "event_id": {
                        "type": "string",
                        "description": "The Google Calendar event ID to delete."
                    }
                },
                "required": ["event_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "check_link_safety",
            "description": "Checks a website URL or link passively for HTTPS/TLS certificate health, security headers, and phishing indicators.",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "The full website URL or hostname to verify (e.g., 'https://example.com')."
                    }
                },
                "required": ["url"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "play_music",
            "description": "Plays music (upbeat, dance, lofi, synthwave, ambient focus, saved playlists, or any song/artist). Uses KALKI's built-in player unless the user names YouTube, Spotify or Apple Music: then set app.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The song, artist, mood (e.g. 'upbeat danceable', 'lofi focus'), or playlist name to play. Without the app name."
                    },
                    "app": {
                        "type": "string",
                        "enum": ["youtube", "spotify", "apple music", "kalki"],
                        "description": "Only when the user named where to play it."
                    }
                },
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "companion_perform",
            "description": "Triggers an animation or visible reaction on KALKI's floating desktop companion on screen (dance, wave, celebrate, stretch, happy, nap, wake, clean).",
            "parameters": {
                "type": "object",
                "properties": {
                    "pose": {
                        "type": "string",
                        "description": "Animation pose: 'dance', 'wave', 'celebrate', 'stretch', 'happy', 'nap', 'wake', or 'clean'."
                    },
                    "message": {
                        "type": "string",
                        "description": "Optional short caption for the companion speech bubble."
                    }
                },
                "required": ["pose"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "inspect_screen",
            "description": "Captures the active desktop screen and window title to see what the user is looking at, debug errors, explain UI dialogs, or summarize visible apps.",
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": "What to look for or answer on the user's screen."
                    }
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "guide_on_screen",
            "description": "Starts an interactive visual step-by-step guide on the user's screen when they ask how or where to do something in an app or website (e.g., 'How do I set up a new Discord server?', 'Where is the export button?'). Captures the display, highlights the target control with the floating pointer, and returns the step instruction to explain.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal": {
                        "type": "string",
                        "description": "The user's goal to guide them through step-by-step on their current screen."
                    }
                },
                "required": ["goal"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "screen_numbers",
            "description": "Overlays numbered badges (1..48) on interactive Windows UI controls ('show'), clears them ('hide'), or safely clicks a numbered control ('click') via ControlGuard.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["show", "hide", "click"],
                        "description": "'show', 'hide', or 'click'."
                    },
                    "number": {
                        "type": "integer",
                        "description": "Badge number (1..48) when action is 'click'."
                    }
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "manage_focus",
            "description": "Starts, stops, pauses, resumes, extends, or checks a Pomodoro/focus timer session.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["start", "stop", "pause", "resume", "extend", "status"],
                        "description": "'start', 'stop', 'pause', 'resume', 'extend', or 'status'."
                    },
                    "label": {
                        "type": "string",
                        "description": "Optional focus session label or task name when starting."
                    },
                    "minutes": {
                        "type": "integer",
                        "description": "Duration in minutes when starting a session (default 25) or extending (default 5)."
                    }
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "add_reminder",
            "description": "Schedules a timed reminder for the user.",
            "parameters": {
                "type": "object",
                "properties": {
                    "text": {
                        "type": "string",
                        "description": "What to remind the user about."
                    },
                    "due": {
                        "type": "string",
                        "description": "When to remind (e.g. 'in 15 minutes', 'tomorrow at 9am', '18:30')."
                    }
                },
                "required": ["text", "due"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_daily_briefing",
            "description": "Builds the user's daily briefing from the sections they chose in Settings (calendar, reminders, tasks, mail, watched sites, screen time, weather). Each section says whether it worked, was empty, isn't set up or failed.",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "system_control",
            "description": "Controls the Windows operating system. Lock, sleep, restart, shutdown, process termination, and other high-impact actions always require an explicit confirmation in the KALKI UI before execution.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "description": "The action to perform: 'lock', 'sleep', 'restart', 'shutdown', 'volume_set', 'brightness_set', 'media_control', 'process_kill', 'battery_status', 'open_app', or 'open_url'."
                    },
                    "target": {
                        "type": "string",
                        "description": "Target parameter: app or web-app name (e.g., 'notepad', 'discord', 'youtube'), full URL ('https://...'), volume level (0-100), brightness percentage (0-100), media command ('play_pause', 'next', 'previous', 'mute'), or process name to kill (e.g. 'chrome.exe')."
                    }
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "read_local_document",
            "description": "Reads the text of a local document or file from the user's computer for context.",
            "parameters": {
                "type": "object",
                "properties": {
                    "filename": {
                        "type": "string",
                        "description": "The name of the file to read (e.g., 'contract.pdf', 'notes.txt')."
                    }
                },
                "required": ["filename"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "manage_tasks",
            "description": "Manage the user's task list (TODO list). Use this to add, list, complete, delete, or clear tasks.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "description": "The action to perform: 'list', 'add', 'complete', 'delete', 'clear_all'."
                    },
                    "text": {
                        "type": "string",
                        "description": "The task text or ID (used for add, complete, delete)."
                    }
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "read_url",
            "description": "Fetches the raw text content of any website URL (for answering questions about a webpage or summarizing).",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "The full URL to read (e.g., 'https://en.wikipedia.org/wiki/Main_Page')."
                    }
                },
                "required": ["url"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_routine",
            "description": "Creates a new custom voice routine/mode for KALKI. Destructive actions are confirmation-gated, and raw shell execution is disabled unless an isolated development runner is explicitly enabled.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "The name of the routine (e.g., 'workout mode', 'reading time')."
                    },
                    "actions": {
                        "type": "array",
                        "items": {
                            "type": "array",
                            "items": {"type": "string"}
                        },
                        "description": "List of actions. Each action is a tuple/list: [action_name, arg1, arg2]. Valid actions: open_app (arg: app_name), open_url (arg: url), set_volume (arg: 0-100), kill_app (arg: app_name), lock_pc, speak (arg: text). Raw run_cmd is disabled in production."
                    },
                    "aliases": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "A list of spoken phrases that should trigger this routine."
                    }
                },
                "required": ["name", "actions"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "mark_emails_as_read",
            "description": "Marks all unread emails in the user's inbox as read.",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "store_user_memory",
            "description": "Save a personal fact, preference, or detail about Sir to his persistent memory bank so it is remembered in future sessions.",
            "parameters": {
                "type": "object",
                "properties": {
                    "fact": {
                        "type": "string",
                        "description": "The personal fact or preference to remember (e.g. 'Sir's favorite programming language is Python')."
                    },
                    "importance": {
                        "type": "integer",
                        "description": "How important this fact is on a scale of 1 to 10 (default 5)."
                    }
                },
                "required": ["fact"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "discord_action",
            "description": "Reads Discord servers/channels or posts a message via configured Discord Bot or Webhook (sending messages requires user confirmation).",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {"type": "string", "description": "'status', 'list_guilds', 'send_message'."},
                    "channel_id": {"type": "string", "description": "Discord channel ID (optional if default channel configured)."},
                    "content": {"type": "string", "description": "Message text to post."}
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "telegram_action",
            "description": "Checks Telegram bot status or posts a message to the configured Telegram chat (sending requires confirmation).",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {"type": "string", "description": "'status' or 'send_message'."},
                    "message": {"type": "string", "description": "Text message to send."}
                },
                "required": ["action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "generate_image",
            "description": "Generates an AI design graphic, thumbnail, banner, presentation cover, or wallpaper in KALKI Designs workspace using a configured provider.",
            "parameters": {
                "type": "object",
                "properties": {
                    "prompt": {"type": "string", "description": "Detailed visual prompt to generate."},
                    "resolution": {"type": "string", "description": "Optional WxH such as '1280x720', '1024x1024', or '1920x1080'."}
                },
                "required": ["prompt"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "find_local_files",
            "description": "Search for local files or folders across Windows Known Folders (Downloads, Desktop, Documents, Videos, Pictures, Music) with fuzzy matching.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Partial filename or keywords (e.g. 'Instagram Reel Finder', 'latest video')."},
                    "folder": {"type": "string", "description": "Optional folder filter: 'downloads', 'desktop', 'documents', 'videos', 'pictures', 'music'."},
                    "kind": {"type": "string", "description": "Optional type hint: 'video', 'audio', 'image', 'document', 'folder'."},
                    "limit": {"type": "integer", "description": "Max results (default 8)."}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "list_folder",
            "description": "List recent safe files and subfolders inside a Windows Known Folder (Downloads, Desktop, Documents, Videos, Pictures, Music).",
            "parameters": {
                "type": "object",
                "properties": {
                    "folder": {"type": "string", "description": "Folder name (default 'downloads')."},
                    "limit": {"type": "integer", "description": "Max items (default 20)."}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "open_local_file",
            "description": "Find and open a local video, audio file, image, document, or folder from Downloads, Desktop, Documents, Videos, Pictures, or Music.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Filename or description (e.g. 'Instagram Reel Finder', 'latest download')."},
                    "path": {"type": "string", "description": "Optional exact safe path returned by find_local_files."},
                    "folder": {"type": "string", "description": "Optional folder hint: 'downloads', 'desktop', 'documents', 'videos', 'pictures', 'music'."},
                    "kind": {"type": "string", "description": "Optional type hint: 'video', 'audio', 'image', 'document', 'folder'."},
                    "reveal": {"type": "boolean", "description": "If true, reveal in Explorer instead of launching."}
                }
            }
        }
    }
]

