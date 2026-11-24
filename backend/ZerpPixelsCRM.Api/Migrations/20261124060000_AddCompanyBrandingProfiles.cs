using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261124060000_AddCompanyBrandingProfiles")]
    public partial class AddCompanyBrandingProfiles : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS company_branding_profiles (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL UNIQUE,
    company_name character varying(200) NULL,
    company_address character varying(500) NULL,
    company_phone character varying(60) NULL,
    company_email character varying(180) NULL,
    company_website character varying(200) NULL,
    ntn_number character varying(80) NULL,
    strn_number character varying(80) NULL,
    authorized_person_name character varying(150) NULL,
    authorized_person_designation character varying(150) NULL,

    header_logo_bytes bytea NULL,
    header_logo_file_name character varying(200) NULL,
    header_logo_width_px integer NULL,
    header_logo_height_px integer NULL,
    header_logo_size_bytes integer NULL,
    header_logo_display_width_mm numeric(8,2) NOT NULL DEFAULT 60,
    header_logo_display_height_mm numeric(8,2) NOT NULL DEFAULT 30,
    header_logo_maintain_aspect boolean NOT NULL DEFAULT TRUE,

    footer_stamp_bytes bytea NULL,
    footer_stamp_file_name character varying(200) NULL,
    footer_stamp_width_px integer NULL,
    footer_stamp_height_px integer NULL,
    footer_stamp_size_bytes integer NULL,
    footer_stamp_display_width_mm numeric(8,2) NOT NULL DEFAULT 30,
    footer_stamp_display_height_mm numeric(8,2) NOT NULL DEFAULT 30,
    footer_stamp_maintain_aspect boolean NOT NULL DEFAULT TRUE,

    signature_bytes bytea NULL,
    signature_file_name character varying(200) NULL,
    signature_width_px integer NULL,
    signature_height_px integer NULL,
    signature_size_bytes integer NULL,
    signature_display_width_mm numeric(8,2) NOT NULL DEFAULT 50,
    signature_display_height_mm numeric(8,2) NOT NULL DEFAULT 20,
    signature_maintain_aspect boolean NOT NULL DEFAULT TRUE,

    apply_to_quotations boolean NOT NULL DEFAULT TRUE,
    apply_to_invoices boolean NOT NULL DEFAULT TRUE,
    show_header_logo boolean NOT NULL DEFAULT TRUE,
    show_company_name boolean NOT NULL DEFAULT TRUE,
    show_company_contact boolean NOT NULL DEFAULT TRUE,
    show_footer_stamp boolean NOT NULL DEFAULT TRUE,
    show_authorized_signature boolean NOT NULL DEFAULT TRUE,
    show_authorized_person_name boolean NOT NULL DEFAULT TRUE,
    show_designation boolean NOT NULL DEFAULT TRUE,

    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ""IX_company_branding_profiles_user_id"" ON company_branding_profiles (user_id);
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"DROP TABLE IF EXISTS company_branding_profiles;");
        }
    }
}
