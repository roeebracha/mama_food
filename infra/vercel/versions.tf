terraform {
  required_version = ">= 1.6"

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "~> 5.31"
    }
  }
}

# The token comes from VERCEL_API_TOKEN in the shell of whoever runs plan or
# apply. It is never written here. State stays local for now (ADR-028).
provider "vercel" {
  team = "roee-bracha-s-projects"
}
