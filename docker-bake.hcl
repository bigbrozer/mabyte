variable "NODE_VERSION" {
  validation {
    condition     = NODE_VERSION != ""
    error_message = "You are missing the version of Node.js used to build the app (see .tool-versions) !"
  }
}

variable "CADDY_VERSION" {
  validation {
    condition     = CADDY_VERSION != ""
    error_message = "You are missing the version of Caddy that should serve the app (see metadata.env) !"
  }
}

target "docker-metadata-action" {}

target "build" {
  inherits   = ["docker-metadata-action"]
  context    = "."
  dockerfile = "Dockerfile"
  args = {
    # https://nodejs.org/en/about/previous-releases
    "NODE_VERSION" = NODE_VERSION,
    # https://github.com/caddyserver/caddy/releases
    "CADDY_VERSION" = CADDY_VERSION,
  }
}
