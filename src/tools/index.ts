import type { ComponentType } from 'react'
import { Base64Tool } from './Base64Tool'
import { ClockTool } from './ClockTool'
import { DiffTool } from './DiffTool'
import { HashTool } from './HashTool'
import { IpTool } from './IpTool'
import { JsonTool } from './JsonTool'
import { JwtTool } from './JwtTool'
import { PasswordTool } from './PasswordTool'
import { QrTool } from './QrTool'
import { RandomTool } from './RandomTool'
import { RegexTool } from './RegexTool'
import { SubnetTool } from './SubnetTool'
import { TimeTool } from './TimeTool'
import { UnicodeTool } from './UnicodeTool'
import { UnitsTool } from './UnitsTool'
import { UrlTool } from './UrlTool'
import { UuidTool } from './UuidTool'

/** The page of every ready tool, by slug (src/lib/tools.ts). */
export const TOOL_PAGES: Record<string, ComponentType> = {
  uuid: UuidTool,
  base64: Base64Tool,
  url: UrlTool,
  hash: HashTool,
  ip: IpTool,
  jwt: JwtTool,
  units: UnitsTool,
  password: PasswordTool,
  random: RandomTool,
  qr: QrTool,
  subnet: SubnetTool,
  json: JsonTool,
  regex: RegexTool,
  diff: DiffTool,
  unicode: UnicodeTool,
  clock: ClockTool,
  time: TimeTool,
}
