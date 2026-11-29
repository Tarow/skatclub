{
  description = "Online Skat";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [ nodejs_24 pnpm sqlite chromium actionlint ];
          # The Playwright MCP looks for Google Chrome in /opt by default, which doesn't exist on NixOS.
          PLAYWRIGHT_MCP_BROWSER = "chromium";
          PLAYWRIGHT_MCP_EXECUTABLE_PATH = "${pkgs.chromium}/bin/chromium";

          E2E_CHROMIUM = "${pkgs.chromium}/bin/chromium";
        };
      });
    };
}
