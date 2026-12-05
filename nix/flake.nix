{
  inputs.nixpkgs.url = "https://channels.nixos.org/nixpkgs-unstable/nixexprs.tar.xz";

  outputs = { nixpkgs, ... }:
    let
      systems = [ "aarch64-darwin" "x86_64-darwin" "aarch64-linux" "x86_64-linux" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
      pnpmVersion = "12.26.0";
    in {
      devShells = forAllSystems (pkgs:
        let
          node = assert pkgs.nodejs_26.version == "26.14.0"; pkgs.nodejs_26;
          pnpm = pkgs.writeShellScriptBin "pnpm" ''
            exec ${node}/bin/npx --yes pnpm@${pnpmVersion} "$@"
          '';
        in {
          default = pkgs.mkShell {
            packages = with pkgs; [ node pnpm bash coreutils curl findutils gh git gitleaks gnugrep gnused gawk jq jujutsu ];
          };
        });
    };
}
